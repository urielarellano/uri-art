import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export type CurrentNote = {
  title: string;
  body: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  post: { title: string; slug: string } | null;
};

/** The homepage "current thing". Refreshed when it or a post changes. */
export async function getCurrentNote(): Promise<CurrentNote | null> {
  "use cache";
  cacheTag("home", "posts");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("current_note")
    .select("title, body, image_path, image_width, image_height, posts(title, slug, published)")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = data.posts as { title: string; slug: string; published: boolean } | { title: string; slug: string; published: boolean }[] | null;
  const post = Array.isArray(raw) ? raw[0] : raw;
  // Visitors can't read drafts anyway (RLS); a draft link simply doesn't appear.
  return { ...data, post: post?.published ? { title: post.title, slug: post.slug } : null };
}
