import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { refreshAtNextScheduledPost } from "@/lib/scheduled";

/**
 * The home page's daily highlight: one published artwork or post, the same
 * for everyone all day. Days change at midnight UTC, like every date on the site.
 */
export type Highlight =
  | {
      kind: "art";
      title: string;
      slug: string;
      image_path: string;
      image_width: number | null;
      image_height: number | null;
      description: string | null;
    }
  | { kind: "post"; title: string; slug: string; excerpt: string | null; thumb_path: string | null };

export async function getDailyHighlight(): Promise<Highlight | null> {
  "use cache";
  // Picks again when art or writing changes (a new piece joins the draw).
  cacheTag("art", "posts");
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  // Good until midnight UTC, when the next day's pick takes over.
  const nextDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const secondsLeft = Math.max(60, Math.ceil((nextDay - now.getTime()) / 1000));
  cacheLife({ revalidate: secondsLeft, expire: secondsLeft + 86400 });
  await refreshAtNextScheduledPost();

  const supabase = createPublicClient();
  const [art, posts] = await Promise.all([
    supabase.from("artworks").select("id").eq("published", true),
    supabase.from("posts").select("id").eq("published", true),
  ]);
  if (art.error) throw new Error(art.error.message);
  if (posts.error) throw new Error(posts.error.message);
  // Sorted, so the same day always gives the same pick.
  const pool = [
    ...art.data.map((a) => ({ kind: "art" as const, id: a.id })),
    ...posts.data.map((p) => ({ kind: "post" as const, id: p.id })),
  ].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!pool.length) return null;
  const pick = pool[hash(day) % pool.length];

  if (pick.kind === "art") {
    const { data, error } = await supabase
      .from("artworks")
      .select("title, slug, image_path, image_width, image_height, description")
      .eq("id", pick.id)
      .single();
    if (error) throw new Error(error.message);
    return { kind: "art", ...data };
  }
  const { data, error } = await supabase.from("posts").select("title, slug, excerpt, thumb_path").eq("id", pick.id).single();
  if (error) throw new Error(error.message);
  return { kind: "post", ...data };
}

/** A small string hash (FNV-1a), so neighboring days land far apart. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
