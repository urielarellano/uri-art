"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdmin, requireAdmin } from "@/lib/auth";
import type { Keep, SaveResult } from "@/lib/draft-saver";
import { toLibraryItem, type LibraryItem } from "@/lib/library";
import { artIdsIn, cleanContent, countWords, isEmptyContent, sameContent, type PostContent } from "@/lib/post-doc";
import { RESERVED_SLUGS, uniquePostSlug } from "@/lib/post-slug";
import { choosePublishedAt } from "@/lib/publish-time";
import { joinSeries, seriesFromForm } from "@/lib/series-admin";
import { slugify } from "@/lib/slug";

/**
 * Actions for posts written in the admin. The editor works on a private copy
 * (post_drafts); publishing copies it to `posts`, which is what visitors see.
 */

export type ArtChoice = LibraryItem & {
  image_path: string;
  image_width: number | null;
  image_height: number | null;
};
export type VersionInfo = {
  id: string;
  createdAt: string;
  automatic: boolean;
  title: string;
  words: number;
  artworks: number;
};
export type PublishResult = { content?: PostContent; revision?: number; error?: string };

const CONTENT_FIELDS = "title, slug, excerpt, body";
const LOGGED_OUT = "You're logged out. Log in again in another tab; your text is kept in this browser.";
/** Automatic versions kept per post. Versions made with "Save draft" are all kept. */
const MAX_AUTOMATIC = 20;

/** Start an empty post, optionally in a series (a new series made here is an ordered story). */
export async function createPost(_prev: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const { supabase } = await requireAdmin();
  const { seriesId, error: seriesError } = await seriesFromForm(supabase, formData, { isStory: true });
  if (seriesError) return { error: seriesError };
  const body = { type: "doc", content: [] };
  const { data: post, error } = await supabase
    .from("posts")
    .insert({ title: "", slug: await uniquePostSlug(supabase, "untitled"), body })
    .select("id")
    .single();
  if (error) return { error: error.message };
  const { error: draftError } = await supabase.from("post_drafts").insert({ post_id: post.id, body });
  if (draftError) {
    await supabase.from("posts").delete().eq("id", post.id);
    return { error: draftError.message };
  }
  const joined = seriesId ? await joinSeries(supabase, seriesId, "post", [post.id]) : {};
  if (joined.error) {
    await supabase.from("posts").delete().eq("id", post.id);
    return { error: joined.error };
  }
  if (seriesId) updateTag("art");
  redirect(`/admin/posts/${post.id}`);
}

/** Save the working copy. `revision` is the one the editor last saw. */
export async function saveDraft(postId: string, input: PostContent, revision: number, keep: Keep): Promise<SaveResult> {
  const admin = await getAdmin();
  if (!admin) return { error: LOGGED_OUT };
  return writeDraft(admin.supabase, postId, cleanContent(input), revision, keep);
}

/**
 * `schedule`: "now" to go live right away, an ISO time to go live then, or
 * nothing to keep the post's date (see lib/publish-time.ts).
 */
export async function publishPost(
  postId: string,
  input: PostContent,
  revision: number,
  schedule?: string | null,
): Promise<PublishResult> {
  const admin = await getAdmin();
  if (!admin) return { error: LOGGED_OUT };
  const { supabase } = admin;
  const content = cleanContent(input);
  content.title = content.title.trim();
  content.excerpt = content.excerpt.trim();

  const saved = await writeDraft(supabase, postId, content, revision, "none");
  if (saved.error) return saved;
  if (saved.otherCopyKept) {
    // Publishing clears the history, so give a chance to look at it first.
    return {
      revision: saved.revision,
      error: "This post was also edited in another tab or device. That copy is in the history below. Check it, then publish again.",
    };
  }
  if (!content.title) return { revision: saved.revision, error: "Give the post a title before publishing." };

  const { data: post } = await supabase.from("posts").select("slug, published, published_at").eq("id", postId).single();
  const when = choosePublishedAt(post, schedule);
  if (when.error !== undefined) return { revision: saved.revision, error: when.error };
  if (content.slug.trim()) content.slug = slugify(content.slug);
  else if (post?.published_at) content.slug = post.slug;
  else content.slug = await uniquePostSlug(supabase, slugify(content.title));
  if (RESERVED_SLUGS.has(content.slug)) {
    return { revision: saved.revision, error: `"${content.slug}" is reserved. Pick another URL name.` };
  }

  // Skip artworks that were deleted in the meantime.
  const wanted = artIdsIn(content.body);
  const { data: art, error: artError } = await supabase.from("artworks").select("id").in("id", wanted);
  if (artError) return { revision: saved.revision, error: artError.message };

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("posts")
    .update({
      title: content.title,
      slug: content.slug,
      excerpt: content.excerpt || null,
      body: content.body,
      published: true,
      published_at: when.at,
      updated_at: now,
    })
    .eq("id", postId);
  if (error) {
    return {
      revision: saved.revision,
      error: error.code === "23505" ? "Another post already uses that URL name." : error.message,
    };
  }
  updateTag("posts");
  updateTag("art"); // Artworks list the posts they're in.

  const links = art.map(({ id }) => ({ post_id: postId, artwork_id: id }));
  const removed = await supabase.from("post_artworks").delete().eq("post_id", postId);
  const added = links.length ? await supabase.from("post_artworks").insert(links) : null;
  const draft = await supabase.from("post_drafts").update({ slug: content.slug }).eq("post_id", postId);
  const failed = removed.error ?? added?.error ?? draft.error;
  if (failed) return { revision: saved.revision, error: `Published, but not finished: ${failed.message}. Publish again.` };

  // Only once everything else worked.
  await supabase.from("post_versions").delete().eq("post_id", postId);
  return { content, revision: saved.revision };
}

/** Take a post off the site. The text stays, as a draft. */
export async function unpublishPost(postId: string): Promise<{ error?: string }> {
  const admin = await getAdmin();
  if (!admin) return { error: LOGGED_OUT };
  const { error } = await admin.supabase.from("posts").update({ published: false }).eq("id", postId);
  if (error) return { error: error.message };
  updateTag("posts");
  updateTag("art");
  return {};
}

export async function listVersions(postId: string): Promise<VersionInfo[]> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("post_versions")
    .select(`id, created_at, automatic, ${CONTENT_FIELDS}`)
    .eq("post_id", postId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data.map((v) => {
    const { title, body } = cleanContent(v as PostContent);
    const artworks = body.content.filter((b) => b.type === "artwork").length;
    return { id: v.id, createdAt: v.created_at, automatic: v.automatic, title, words: countWords(body), artworks };
  });
}

export async function getVersion(versionId: string): Promise<PostContent | null> {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("post_versions").select(CONTENT_FIELDS).eq("id", versionId).maybeSingle();
  return data ? cleanContent(data as PostContent) : null;
}

/** All uploaded art, newest first, for the "Add art" window. */
const ART_FIELDS =
  "id, title, image_path, thumb_path, image_width, image_height, published, created_at, category, made_on, series_items(series(title))";
/** Artworks fetched per page for the "Add art" window. */
const ART_PAGE = 48;

const toArtChoices = (rows: Record<string, any>[]): ArtChoice[] => // eslint-disable-line @typescript-eslint/no-explicit-any
  rows.map((a) => ({
    ...toLibraryItem("art", a as Parameters<typeof toLibraryItem>[1]),
    image_path: a.image_path,
    image_width: a.image_width,
    image_height: a.image_height,
  }));

/** One page of art for the "Add art" window, newest first. `hasMore` is true if there's another page after it. */
export async function getArtPage(offset: number): Promise<{ items: ArtChoice[]; hasMore: boolean }> {
  const { supabase } = await requireAdmin();
  const start = Math.max(0, Math.floor(offset) || 0);
  const { data, error } = await supabase
    .from("artworks")
    .select(ART_FIELDS)
    .order("created_at", { ascending: false })
    .range(start, start + ART_PAGE); // One more than a page, to know if there's more.
  if (error) throw new Error(error.message);
  return { items: toArtChoices(data.slice(0, ART_PAGE)), hasMore: data.length > ART_PAGE };
}

/** Specific artworks (the ones already in a post), whichever page they'd be on. */
export async function getArtByIds(ids: string[]): Promise<ArtChoice[]> {
  const { supabase } = await requireAdmin();
  const wanted = ids.filter((id) => typeof id === "string").slice(0, 200);
  if (!wanted.length) return [];
  const { data, error } = await supabase.from("artworks").select(ART_FIELDS).in("id", wanted);
  if (error) throw new Error(error.message);
  return toArtChoices(data);
}

// ---------- internals ----------

async function writeDraft(
  supabase: SupabaseClient,
  postId: string,
  content: PostContent,
  revision: number,
  keep: Keep,
): Promise<SaveResult> {
  const { data: current, error: readError } = await supabase
    .from("post_drafts")
    .select(`revision, ${CONTENT_FIELDS}`)
    .eq("post_id", postId)
    .maybeSingle();
  if (readError) return { error: readError.message };
  if (!current) return { error: "This post was deleted." };

  // Someone (probably you, on another device) saved since this editor last did.
  // Keep that copy in the history instead of silently replacing it.
  const before = cleanContent(current as unknown as PostContent);
  const otherCopy = current.revision !== revision && !sameContent(before, content);
  if (otherCopy || (keep === "previous" && !sameContent(before, content))) {
    const error = await addVersion(supabase, postId, before, true);
    if (error) return { error };
  }

  const { data: updated, error } = await supabase
    .from("post_drafts")
    .update({ ...content, revision: current.revision + 1, saved_at: new Date().toISOString() })
    .eq("post_id", postId)
    .eq("revision", current.revision)
    .select("revision")
    .maybeSingle();
  if (error) return { error: error.message };
  if (!updated) return { error: "Another save was running." }; // The editor tries again by itself.

  if (keep === "new") {
    const versionError = await addVersion(supabase, postId, content, false);
    if (versionError) return { error: versionError };
  }
  // Show the working title in the admin lists until the post is published.
  await supabase
    .from("posts")
    .update({ title: content.title, excerpt: content.excerpt || null, updated_at: new Date().toISOString() })
    .eq("id", postId)
    .eq("published", false);
  return { revision: updated.revision, otherCopyKept: otherCopy };
}

/** Add to the history, unless it's empty or the same as the newest version. Returns an error message. */
async function addVersion(supabase: SupabaseClient, postId: string, content: PostContent, automatic: boolean) {
  if (isEmptyContent(content)) return;
  const { data: newest, error: readError } = await supabase
    .from("post_versions")
    .select(`id, automatic, ${CONTENT_FIELDS}`)
    .eq("post_id", postId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readError) return readError.message;
  if (newest && sameContent(newest as unknown as PostContent, content)) {
    // Saved on purpose now, so it shouldn't be cleaned up as an automatic one.
    if (newest.automatic && !automatic) {
      const { error } = await supabase.from("post_versions").update({ automatic: false }).eq("id", newest.id);
      return error?.message;
    }
    return;
  }
  const { error } = await supabase.from("post_versions").insert({ ...content, post_id: postId, automatic });
  if (error) return error.message;

  if (automatic) {
    const { data: old } = await supabase
      .from("post_versions")
      .select("id")
      .eq("post_id", postId)
      .eq("automatic", true)
      .order("created_at", { ascending: false })
      .range(MAX_AUTOMATIC, MAX_AUTOMATIC + 50);
    if (old?.length) await supabase.from("post_versions").delete().in("id", old.map((v) => v.id));
  }
}
