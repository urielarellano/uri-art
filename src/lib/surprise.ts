import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { refreshAtNextScheduledPost } from "@/lib/scheduled";
import { createPublicClient } from "@/lib/supabase/public";

/** Every published artwork and post page, for the header's "Surprise me" dice. */
export async function getSurprisePool(): Promise<string[]> {
  "use cache";
  cacheTag("art", "posts");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const supabase = createPublicClient();
  const [art, posts] = await Promise.all([
    supabase.from("artworks").select("slug").eq("published", true),
    supabase.from("posts").select("slug").eq("published", true),
  ]);
  if (art.error) throw new Error(art.error.message);
  if (posts.error) throw new Error(posts.error.message);
  return [...art.data.map((a) => `/art/${a.slug}`), ...posts.data.map((p) => `/writing/${p.slug}`)];
}
