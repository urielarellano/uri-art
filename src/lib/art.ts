import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { ViewerArt, ViewerItem } from "@/components/art/art-viewer";
import { inSeriesOrder, type SeriesOrderFields } from "@/lib/series";
import { artInSeriesHref, postInSeriesHref } from "@/lib/series-link";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Public reads of published art. Cached, and refreshed whenever art changes
 * in the admin (the admin actions call updateTag("art")).
 *
 * Order: newest upload first, except in a series, which has its own order
 * (see lib/series.ts).
 */

export const ART_PER_PAGE = 24;

export type Category = "sketch" | "finished";

export type ArtItem = {
  id: string;
  title: string;
  slug: string;
  category: Category;
  image_path: string;
  thumb_path: string | null;
  image_width: number | null;
  image_height: number | null;
  description: string | null;
  made_on: string | null;
  series: { title: string; slug: string; published: boolean } | null;
  /** Posts written in the admin that include it. */
  posts: { title: string; slug: string; published: boolean }[];
};

/** `series` is null here if the series is hidden. */
export type Artwork = ArtItem & { created_at: string };

export type SeriesSummary = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  /** An ordered story, rather than a collection. */
  isStory: boolean;
  /** The chosen thumbnail, or that of the first item that has one. */
  coverPath: string | null;
  count: number;
  /** How many of those are writings. */
  postCount: number;
};

/** Something in a series: an artwork or a post. */
export type SeriesEntry =
  | (ArtItem & { kind: "art" })
  | { kind: "post"; id: string; title: string; slug: string; excerpt: string | null; thumb_path: string | null };

/** A series with everything in it, in order. */
export type Series = Omit<SeriesSummary, "id" | "count" | "postCount"> & { entries: SeriesEntry[] };

/** Where an artwork or post is in its series. */
export type SeriesPlace = { series: Series; index: number };

export const entryHref = (entry: SeriesEntry) =>
  entry.kind === "art" ? artInSeriesHref(entry.slug) : postInSeriesHref(entry.slug);

const ITEM_FIELDS = "id, title, slug, category, image_path, thumb_path, image_width, image_height, description, made_on, series(title, slug, published), posts(title, slug, published)";

const SERIES_ENTRIES = `artworks(${ITEM_FIELDS}, published, series_pinned, series_position, created_at), posts(id, title, slug, excerpt, thumb_path, published, series_pinned, series_position, created_at)`;

export async function getArtPage(
  category: Category,
  page: number,
): Promise<{ items: ArtItem[]; totalPages: number; total: number }> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const supabase = createPublicClient();
  const from = (page - 1) * ART_PER_PAGE;
  const { data, count, error } = await supabase
    .from("artworks")
    .select(ITEM_FIELDS, { count: "exact" })
    .eq("published", true)
    .eq("category", category)
    .order("created_at", { ascending: false })
    .range(from, from + ART_PER_PAGE - 1);
  const pagesFor = (n: number | null) => Math.max(1, Math.ceil((n ?? 0) / ART_PER_PAGE));

  // A page past the end is an error in Supabase; treat it as empty.
  if (error?.code === "PGRST103") {
    const { count: total, error: countError } = await supabase
      .from("artworks")
      .select("id", { count: "exact", head: true })
      .eq("published", true)
      .eq("category", category);
    if (countError) throw new Error(countError.message);
    return { items: [], totalPages: pagesFor(total), total: total ?? 0 };
  }
  if (error) throw new Error(error.message);
  return { items: (data ?? []) as unknown as ArtItem[], totalPages: pagesFor(count), total: count ?? 0 };
}

/** Every published piece (or every one in a category), newest first, for the full-screen viewer. */
export async function getAllArt(category?: Category): Promise<ArtItem[]> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  let query = createPublicClient().from("artworks").select(ITEM_FIELDS).eq("published", true);
  if (category) query = query.eq("category", category);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ArtItem[];
}

/** These published pieces, in the order of `ids`. */
export async function getArtByIds(ids: string[]): Promise<ArtItem[]> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  if (!ids.length) return [];
  const { data, error } = await createPublicClient()
    .from("artworks")
    .select(ITEM_FIELDS)
    .eq("published", true)
    .in("id", ids);
  if (error) throw new Error(error.message);
  const byId = new Map((data as unknown as ArtItem[]).map((a) => [a.id, a]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** What the full-screen viewer needs, in the order given. */
export function toViewerItems(items: ViewerSource[]): ViewerArt[] {
  return items.map((a) => ({
    kind: "art",
    id: a.id,
    title: a.title,
    slug: a.slug,
    image_path: a.image_path,
    image_width: a.image_width,
    image_height: a.image_height,
    hasPage: true,
    ...shorten(a.description),
    date: formatArtDate(a.made_on),
    series: a.series?.published ? { title: a.series.title, slug: a.series.slug } : null,
    posts: a.posts.filter((p) => p.published).map(({ title, slug }) => ({ title, slug })),
  }));
}

/** The same for a series, where posts are shown as a card. */
export function toSeriesViewerItems(entries: SeriesEntry[]): ViewerItem[] {
  return entries.flatMap((e): ViewerItem[] =>
    e.kind === "art"
      ? toViewerItems([e]).map((item) => ({ ...item, inSeries: true }))
      : [{ kind: "post", id: e.id, title: e.title, slug: e.slug, excerpt: e.excerpt, thumb_path: e.thumb_path }],
  );
}

type ViewerSource = Omit<ArtItem, "category" | "thumb_path">;

/** The viewer shows about this much of a description, then "Read more". */
const VIEWER_DESCRIPTION = 320;

function shorten(text: string | null): Pick<ViewerArt, "description" | "descriptionCut"> {
  if (!text || text.length <= VIEWER_DESCRIPTION) return { description: text, descriptionCut: false };
  // Cut at the last space, so no word is split.
  return { description: `${text.slice(0, VIEWER_DESCRIPTION).replace(/\s+\S*$/, "")}…`, descriptionCut: true };
}

export async function getArtworkBySlug(slug: string): Promise<Artwork | null> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("artworks")
    .select(`${ITEM_FIELDS}, created_at`)
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const art = data as unknown as Artwork;
  return {
    ...art,
    series: art.series?.published ? art.series : null,
    posts: art.posts.filter((p) => p.published),
  };
}

/** The pieces before (newer) and after (older) this one in the same category. */
export async function getNeighbors(
  art: Pick<Artwork, "category" | "created_at">,
): Promise<{ newer: ArtItem | null; older: ArtItem | null }> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const supabase = createPublicClient();
  const base = () =>
    supabase.from("artworks").select(ITEM_FIELDS).eq("published", true).eq("category", art.category).limit(1);
  const [newer, older] = await Promise.all([
    base().gt("created_at", art.created_at).order("created_at", { ascending: true }).maybeSingle(),
    base().lt("created_at", art.created_at).order("created_at", { ascending: false }).maybeSingle(),
  ]);
  return { newer: (newer.data as unknown as ArtItem) ?? null, older: (older.data as unknown as ArtItem) ?? null };
}

export async function getSeriesList(): Promise<SeriesSummary[]> {
  "use cache";
  cacheTag("art", "posts");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("series")
    .select(`id, title, slug, description, cover_path, is_story, sort_order, ${SERIES_ENTRIES}`)
    .eq("published", true)
    .order("sort_order")
    .order("title");
  if (error) throw new Error(error.message);

  return (data ?? [])
    .map((s) => {
      const { entries, ...series } = toSeries(s as unknown as SeriesRow);
      return { id: s.id, ...series, count: entries.length, postCount: entries.filter((e) => e.kind === "post").length };
    })
    .filter((s) => s.count > 0);
}

export async function getSeriesBySlug(slug: string): Promise<Series | null> {
  "use cache";
  cacheTag("art", "posts");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("series")
    .select(`title, slug, description, cover_path, is_story, ${SERIES_ENTRIES}`)
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && toSeries(data as unknown as SeriesRow);
}

/** Where an artwork or post is in its series; null if it isn't in a visible one. */
export async function getSeriesPlace(item: {
  id: string;
  series: { slug: string } | null;
}): Promise<SeriesPlace | null> {
  const series = item.series && (await getSeriesBySlug(item.series.slug));
  const index = series ? series.entries.findIndex((e) => e.id === item.id) : -1;
  return series && index >= 0 ? { series, index } : null;
}

export async function getArtSlugs(): Promise<{ art: string[]; series: string[] }> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const supabase = createPublicClient();
  const [art, series] = await Promise.all([
    supabase.from("artworks").select("slug").eq("published", true),
    supabase.from("series").select("slug").eq("published", true),
  ]);
  if (art.error) throw new Error(art.error.message);
  if (series.error) throw new Error(series.error.message);
  return { art: art.data.map((r) => r.slug), series: series.data.map((r) => r.slug) };
}

/** Dates are shown in UTC so the server and every visitor see the same day. */
export function formatArtDate(date: string | null): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(date));
}

// ---------- internals ----------

type EntryRow<T> = T & SeriesOrderFields & { published: boolean };
type SeriesRow = {
  title: string;
  slug: string;
  description: string | null;
  cover_path: string | null;
  is_story: boolean;
  artworks: EntryRow<ArtItem>[] | null;
  posts: EntryRow<Omit<Extract<SeriesEntry, { kind: "post" }>, "kind">>[] | null;
};

function toSeries(row: SeriesRow): Series {
  // RLS already hides drafts from visitors, but filter anyway.
  const entries = inSeriesOrder(
    [
      ...(row.artworks ?? []).map((a) => ({ ...a, kind: "art" as const })),
      ...(row.posts ?? []).map((p) => ({ ...p, kind: "post" as const })),
    ],
    row.is_story,
  ).filter((entry) => entry.published);
  return {
    title: row.title,
    slug: row.slug,
    description: row.description,
    isStory: row.is_story,
    coverPath: row.cover_path ?? entries.find((e) => e.thumb_path)?.thumb_path ?? null,
    entries,
  };
}
