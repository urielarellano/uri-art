"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/auth";
import { convertGoogleDocHtml, fillImagePlaceholders, type ExtractedImage } from "@/lib/gdoc/convert";
import { extractDocId, fetchGoogleDocHtml } from "@/lib/gdoc/fetch";
import { isUploadedImagePath } from "@/lib/images/paths";
import type { UploadedImage } from "@/lib/images/upload";
import { RESERVED_SLUGS, uniquePostSlug } from "@/lib/post-slug";
import { choosePublishedAt, isScheduled } from "@/lib/publish-time";
import { joinSeries, seriesFromForm } from "@/lib/series-admin";
import { slugify } from "@/lib/slug";
import { MEDIA_BUCKET, mediaUrl } from "@/lib/supabase/env";

export type ActionState = { error?: string; message?: string };

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * Import a Google Doc as a new draft post, or re-sync the post made from it.
 * A series chosen in the form is added either way; "None" adds none.
 * A new series made here is an ordered story.
 */
export async function importGoogleDoc(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const docId = extractDocId(String(formData.get("link") ?? ""));
  if (!docId) return { error: "That doesn't look like a Google Docs link." };

  let postId: string;
  try {
    postId = await syncFromDoc(supabase, docId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Import failed." };
  }
  updateTag("posts");
  // After the import, so a failed import doesn't leave an empty new series behind.
  const { seriesId, error: seriesError } = await seriesFromForm(supabase, formData, { isStory: true });
  const moved = seriesId ? await joinSeries(supabase, seriesId, "post", [postId]) : {};
  if (seriesError || moved.error) {
    return { error: `The doc was imported (see the post list), but adding it to the series failed: ${seriesError ?? moved.error}` };
  }
  if (seriesId) updateTag("art");
  redirect(`/admin/posts/${postId}`);
}

export async function resyncPost(formData: FormData): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: post } = await supabase
    .from("posts")
    .select("id, source_doc_id")
    .eq("id", String(formData.get("id")))
    .single();
  if (!post?.source_doc_id) return;
  await syncFromDoc(supabase, post.source_doc_id);
  updateTag("posts");
}

export async function savePost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const title = String(formData.get("title") ?? "").trim();
  const slug = slugify(String(formData.get("slug") ?? "") || title);
  const excerpt = String(formData.get("excerpt") ?? "").trim() || null;
  const published = formData.get("published") === "on";
  if (!title) return { error: "Give the post a title." };
  if (RESERVED_SLUGS.has(slug)) return { error: `"${slug}" is reserved. Pick another URL name.` };

  // Empty publishes right away (or keeps the date it already has).
  const schedule = String(formData.get("publish_at") ?? "") || null;
  if (schedule && !published) return { error: "Tick Published to schedule it, or clear the time." };

  const { data: existing } = await supabase.from("posts").select("published, published_at").eq("id", id).single();
  // Clearing the time of a scheduled post publishes it now.
  const when = published ? choosePublishedAt(existing, schedule ?? (existing && isScheduled(existing) ? "now" : null)) : null;
  if (when?.error !== undefined) return { error: when.error };
  const { error } = await supabase
    .from("posts")
    .update({
      title,
      slug,
      excerpt,
      published,
      published_at: when ? when.at : existing?.published_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) {
    return { error: error.code === "23505" ? "Another post already uses that URL name." : error.message };
  }
  updateTag("posts");
  if (!published) return { message: "Saved as draft." };
  return { message: when && new Date(when.at).getTime() > Date.now() ? "Saved and scheduled." : "Saved and published." };
}

/** Save a newly uploaded thumbnail for a post, replacing (and deleting) the old one. */
export async function setPostImage(postId: string, image: UploadedImage): Promise<{ error?: string }> {
  const { supabase } = await requireAdmin();
  if (!isUploadedImagePath(image.imagePath, "post-thumbs") || !isUploadedImagePath(image.thumbPath, "post-thumbs")) {
    return { error: "Bad image path." };
  }
  const { data: old } = await supabase.from("posts").select("image_path, thumb_path").eq("id", postId).single();
  const { error } = await supabase
    .from("posts")
    .update({
      image_path: image.imagePath,
      thumb_path: image.thumbPath,
      image_width: Math.round(image.width) || null,
      image_height: Math.round(image.height) || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", postId);
  if (error) return { error: error.message };
  await removePostFiles(supabase, postId, [old?.image_path, old?.thumb_path]);
  updateTag("posts");
  return {};
}

/** Use the picture of an artwork or another post as the thumbnail. */
export async function setPostImageFrom(
  postId: string,
  from: { kind: "art" | "post"; id: string },
): Promise<{ error?: string }> {
  const { supabase } = await requireAdmin();
  const fields = "image_path, thumb_path, image_width, image_height";
  const [{ data: picture }, { data: old }] = await Promise.all([
    supabase.from(from.kind === "post" ? "posts" : "artworks").select(fields).eq("id", from.id).maybeSingle(),
    supabase.from("posts").select("image_path, thumb_path").eq("id", postId).maybeSingle(),
  ]);
  if (!picture?.thumb_path) return { error: "That one has no picture." };
  const { error } = await supabase
    .from("posts")
    .update({ ...picture, updated_at: new Date().toISOString() })
    .eq("id", postId);
  if (error) return { error: error.message };
  // Only deletes pictures uploaded for a post, so artworks keep theirs.
  if (old?.thumb_path !== picture.thumb_path) await removePostFiles(supabase, postId, [old?.image_path, old?.thumb_path]);
  updateTag("posts");
  return {};
}

export async function removePostImage(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: old } = await supabase.from("posts").select("image_path, thumb_path").eq("id", id).single();
  await supabase
    .from("posts")
    .update({ image_path: null, thumb_path: null, image_width: null, image_height: null })
    .eq("id", id);
  await removePostFiles(supabase, id, [old?.image_path, old?.thumb_path]);
  updateTag("posts");
}

/** Delete a post, its thumbnail and the images imported from its Google Doc. */
export async function deletePost(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: post } = await supabase
    .from("posts")
    .select("source_doc_id, image_path, thumb_path")
    .eq("id", id)
    .single();
  if (post) {
    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) throw new Error(error.message);
    await removePostFiles(supabase, id, [post.image_path, post.thumb_path]);
    if (post.source_doc_id) await removeOldImages(supabase, `posts/${post.source_doc_id}`);
  }
  updateTag("posts");
  updateTag("art"); // Artworks list the posts they're in.
  redirect("/admin/writing");
}

// ---------- internals ----------

/**
 * Delete a post's old thumbnail files, unless they belong to an artwork or
 * another post or series still uses them.
 */
async function removePostFiles(supabase: SupabaseClient, postId: string, paths: (string | null | undefined)[]) {
  const safe = paths.filter((p): p is string => isUploadedImagePath(p, "post-thumbs"));
  if (!safe.length) return;
  const [posts, series] = await Promise.all([
    supabase.from("posts").select("id").in("thumb_path", safe).neq("id", postId).limit(1),
    supabase.from("series").select("id").in("cover_path", safe).limit(1),
  ]);
  // If unsure, keep the files: an unused file is better than a broken picture.
  if (posts.error || series.error || posts.data.length || series.data.length) return;
  await supabase.storage.from(MEDIA_BUCKET).remove(safe);
}

async function syncFromDoc(supabase: SupabaseClient, docId: string): Promise<string> {
  const source = await fetchGoogleDocHtml(docId);
  const converted = convertGoogleDocHtml(source);

  // Upload images into a fresh folder, then remove the previous sync's images.
  const folder = `posts/${docId}`;
  const stamp = Date.now().toString(36);
  const urls = new Map<number, string>();
  for (const image of converted.images) {
    const { bytes, mime } = await imageBytes(image);
    const ext = IMAGE_TYPES[mime];
    if (!ext) continue; // unsupported type: leave it out
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error(`Image ${image.index + 1} is larger than 20 MB.`);
    const path = `${folder}/${stamp}-${image.index}.${ext}`;
    const { error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(path, bytes, { contentType: mime, cacheControl: "31536000", upsert: true });
    if (error) throw new Error(`Couldn't upload image ${image.index + 1}: ${error.message}`);
    urls.set(image.index, mediaUrl(path));
  }
  // Images that failed to convert are removed rather than left as broken placeholders.
  const contentHtml = fillImagePlaceholders(converted.html, urls).replace(/<img src="gdoc-image:\d+"[^>]*>/g, "");

  const now = new Date().toISOString();
  const { data: existing } = await supabase.from("posts").select("id").eq("source_doc_id", docId).maybeSingle();

  let postId: string;
  if (existing) {
    const { error } = await supabase
      .from("posts")
      .update({ content_html: contentHtml, synced_at: now, updated_at: now })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
    postId = existing.id;
  } else {
    const title = converted.firstLine || "Untitled";
    const { data, error } = await supabase
      .from("posts")
      .insert({
        title,
        slug: await uniquePostSlug(supabase, slugify(title)),
        content_html: contentHtml,
        source_doc_id: docId,
        synced_at: now,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    postId = data.id;
  }

  await removeOldImages(supabase, folder, stamp);
  return postId;
}

async function imageBytes(image: ExtractedImage): Promise<{ bytes: Uint8Array; mime: string }> {
  if (image.kind === "data") {
    return { bytes: Buffer.from(image.base64, "base64"), mime: image.mime.toLowerCase() };
  }
  const host = new URL(image.url).hostname;
  if (!/(^|\.)(googleusercontent|google)\.com$/.test(host) || !image.url.startsWith("https://")) {
    throw new Error(`Image ${image.index + 1} isn't hosted by Google, so it was skipped. Paste it into the doc directly.`);
  }
  const res = await fetch(image.url, { cache: "no-store", redirect: "error" });
  if (!res.ok) throw new Error(`Couldn't download image ${image.index + 1} from Google.`);
  const mime = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  return { bytes: new Uint8Array(await res.arrayBuffer()), mime };
}

/** Delete a doc's imported images, except those from the sync stamped `keepStamp` (if given). */
async function removeOldImages(supabase: SupabaseClient, folder: string, keepStamp?: string) {
  const { data: files } = await supabase.storage.from(MEDIA_BUCKET).list(folder, { limit: 1000 });
  const old = (files ?? [])
    .filter((f) => !keepStamp || !f.name.startsWith(`${keepStamp}-`))
    .map((f) => `${folder}/${f.name}`);
  if (old.length) await supabase.storage.from(MEDIA_BUCKET).remove(old);
}
