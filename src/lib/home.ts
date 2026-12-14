import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { normalizeHomeSections, type HomeSection } from "@/lib/home-sections";
import { createPublicClient } from "@/lib/supabase/public";

export type CurrentNote = {
  title: string;
  body: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  /** Where "Read more" / "See more" goes: a post, an artwork or a series. */
  link: { href: string; label: string } | null;
};

type Linked = { slug: string; published: boolean };

/** The homepage "current thing". Refreshed when it, or what it links to, changes. */
export async function getCurrentNote(): Promise<CurrentNote | null> {
  "use cache";
  cacheTag("home", "posts", "art");
  cacheLife("days");

  const supabase = createPublicClient();
  const base = "title, body, image_path, image_width, image_height, posts(slug, published)";
  let { data, error } = await supabase
    .from("current_note")
    .select(`${base}, link_label, artworks(slug, published), series(slug, published)`)
    .eq("id", 1)
    .maybeSingle();
  // Before the settings SQL adds art and series links: post links only.
  if (error) ({ data, error } = await supabase.from("current_note").select(base).eq("id", 1).maybeSingle());
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { posts, artworks, series, link_label, ...note } = data as typeof data & { artworks?: unknown; series?: unknown; link_label?: string };
  // Visitors can't read drafts anyway (RLS); a link to one simply doesn't appear.
  const visible = (raw: unknown) => {
    const row = (Array.isArray(raw) ? raw[0] : raw) as Linked | null | undefined;
    return row?.published ? row.slug : null;
  };
  const post = visible(posts);
  const art = visible(artworks);
  const inSeries = visible(series);
  const link = post
    ? { href: `/writing/${post}`, label: "Read more" }
    : art
      ? { href: `/art/${art}`, label: "See the piece" }
      : inSeries
        ? { href: `/art/series/${inSeries}`, label: "See the series" }
        : null;
  // Your own link text, if set in admin Home.
  if (link && link_label?.trim()) link.label = link_label.trim();
  return { ...note, link };
}

/** Which home page sections show, in order (set in admin Home). */
export async function getHomeSections(): Promise<HomeSection[]> {
  "use cache";
  cacheTag("settings");
  cacheLife("days");

  const { data, error } = await createPublicClient().from("site_settings").select("home_sections").eq("id", 1).maybeSingle();
  // Before the settings SQL has been run: every section, in the usual order.
  return normalizeHomeSections(error ? null : data?.home_sections);
}
