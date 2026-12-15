import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { normalizeHomeSections, type HomeSection } from "@/lib/home-sections";
import { createPublicClient } from "@/lib/supabase/public";
import { refreshAtNextScheduledPost } from "@/lib/scheduled";

export type HomeLink = { href: string; label: string };

export type CurrentNote = {
  title: string;
  body: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  /** Where "Read more" / "See more" goes: a post, an artwork or a series. */
  link: HomeLink | null;
};

/** An earlier "current thing", kept in the Now log. */
export type NowEntry = CurrentNote & { id: string; created_at: string };

type Linked = { slug: string; published: boolean };
type LinkColumns = { posts?: unknown; artworks?: unknown; series?: unknown; link_label?: string | null };

/** What the current thing and Now log entries select to build their link. */
const LINK_SELECT = "link_label, posts(slug, published), artworks(slug, published), series(slug, published)";

/**
 * The link of a current thing or Now log entry, from its joined post, artwork
 * or series. Drafts don't count: visitors can't read them anyway (RLS).
 */
function toLink({ posts, artworks, series, link_label }: LinkColumns): HomeLink | null {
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
  return link;
}

/** The homepage "current thing". Refreshed when it, or what it links to, changes. */
export async function getCurrentNote(): Promise<CurrentNote | null> {
  "use cache";
  cacheTag("home", "posts", "art");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const supabase = createPublicClient();
  const base = "title, body, image_path, image_width, image_height";
  let { data, error } = await supabase.from("current_note").select(`${base}, ${LINK_SELECT}`).eq("id", 1).maybeSingle();
  // Before the settings SQL adds art and series links: post links only.
  if (error) {
    ({ data, error } = await supabase.from("current_note").select(`${base}, posts(slug, published)`).eq("id", 1).maybeSingle());
  }
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { posts, artworks, series, link_label, ...note } = data as typeof data & LinkColumns;
  return { ...note, link: toLink({ posts, artworks, series, link_label }) };
}

/** The Now log, newest first. Empty if the table is missing. */
export async function getNowEntries(): Promise<NowEntry[]> {
  "use cache";
  cacheTag("home", "posts", "art");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const { data, error } = await createPublicClient()
    .from("now_entries")
    .select(`id, created_at, title, body, image_path, image_width, image_height, ${LINK_SELECT}`)
    .order("created_at", { ascending: false });
  if (error) return [];
  return data.map(({ posts, artworks, series, link_label, ...entry }) => ({
    ...entry,
    link: toLink({ posts, artworks, series, link_label }),
  }));
}

/**
 * The Now log without the entry that just repeats the current thing (saving the
 * current thing updates today's entry, so the newest one usually matches it).
 */
export function earlierEntries(note: CurrentNote | null, entries: NowEntry[]): NowEntry[] {
  const [newest, ...rest] = entries;
  const same =
    note &&
    newest &&
    newest.title === note.title &&
    newest.body === note.body &&
    newest.image_path === note.image_path &&
    newest.link?.href === note.link?.href &&
    newest.link?.label === note.link?.label;
  return same ? rest : entries;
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

/** The link preview image's path (set in admin Home), or null. */
export async function getLinkPreviewPath(): Promise<string | null> {
  "use cache";
  cacheTag("settings");
  cacheLife("days");

  const { data, error } = await createPublicClient().from("site_settings").select("og_image_path").eq("id", 1).maybeSingle();
  // Before the column exists (supabase/schema.sql): no image.
  return error ? null : (data?.og_image_path ?? null);
}
