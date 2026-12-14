import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cleanDoc, type PostDoc } from "@/lib/post-doc";
import { createPublicClient } from "@/lib/supabase/public";
import { refreshAtNextScheduledPost } from "@/lib/scheduled";
import { SERIES_OF, seriesOf, type SeriesRef } from "@/lib/art";

/**
 * Public reads of published posts. Cached, and refreshed whenever a post is
 * saved in the admin (the admin actions call updateTag("posts")).
 */

export const POSTS_PER_PAGE = 10;

export type PostSummary = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  published_at: string | null;
  thumb_path: string | null;
};

export type Post = PostSummary & {
  /** Set for posts written in the admin; null for Google Doc posts, which use content_html. */
  body: PostDoc | null;
  content_html: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  /** Its published series, the one it joined first first. */
  series: SeriesRef[];
};

export async function getPostPage(page: number): Promise<{ posts: PostSummary[]; totalPages: number }> {
  "use cache";
  cacheTag("posts");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const supabase = createPublicClient();
  const from = (page - 1) * POSTS_PER_PAGE;
  const { data, count, error } = await supabase
    .from("posts")
    .select("id, title, slug, excerpt, published_at, thumb_path", { count: "exact" })
    .eq("published", true)
    .order("published_at", { ascending: false, nullsFirst: false })
    .range(from, from + POSTS_PER_PAGE - 1);
  const pagesFor = (n: number | null) => Math.max(1, Math.ceil((n ?? 0) / POSTS_PER_PAGE));

  // Asking for a page past the end is an error in Supabase ("range not
  // satisfiable"); treat it as an empty page and count the posts separately.
  if (error?.code === "PGRST103") {
    const { count: total, error: countError } = await supabase
      .from("posts")
      .select("id", { count: "exact", head: true })
      .eq("published", true);
    if (countError) throw new Error(countError.message);
    return { posts: [], totalPages: pagesFor(total) };
  }
  if (error) throw new Error(error.message);
  return { posts: data ?? [], totalPages: pagesFor(count) };
}

export async function getPostBySlug(slug: string): Promise<Post | null> {
  "use cache";
  cacheTag("posts", "art"); // Series changes refresh "art".
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const { data, error } = await createPublicClient()
    .from("posts")
    .select(
      `id, title, slug, excerpt, published_at, thumb_path, content_html, image_path, image_width, image_height, body, ${SERIES_OF}`,
    )
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { series_items, ...post } = data;
  return { ...post, body: post.body ? cleanDoc(post.body) : null, series: seriesOf(series_items) };
}

export async function getPublishedSlugs(): Promise<string[]> {
  "use cache";
  cacheTag("posts");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const { data, error } = await createPublicClient().from("posts").select("slug").eq("published", true);
  if (error) throw new Error(error.message);
  return (data ?? []).map((p) => p.slug);
}

/** Dates are shown in UTC so the server and every visitor see the same day. */
export function formatPostDate(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));
}

export type PostLink = { title: string; slug: string };

/** The posts before (newer) and after (older) this one in the writing list. */
export async function getPostNeighbors(
  post: Pick<Post, "published_at">,
): Promise<{ newer: PostLink | null; older: PostLink | null }> {
  "use cache";
  cacheTag("posts");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  if (!post.published_at) return { newer: null, older: null };
  const supabase = createPublicClient();
  const base = () => supabase.from("posts").select("title, slug").eq("published", true).limit(1);
  const [newer, older] = await Promise.all([
    base().gt("published_at", post.published_at).order("published_at", { ascending: true }).maybeSingle(),
    base().lt("published_at", post.published_at).order("published_at", { ascending: false }).maybeSingle(),
  ]);
  if (newer.error) throw new Error(newer.error.message);
  if (older.error) throw new Error(older.error.message);
  return { newer: newer.data ?? null, older: older.data ?? null };
}
