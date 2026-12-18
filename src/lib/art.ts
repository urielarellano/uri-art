import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { ViewerArt, ViewerItem } from "@/components/art/art-viewer";
import { inSeriesOrder, type SeriesOrderFields } from "@/lib/series";
import { artInSeriesHref, postInSeriesHref } from "@/lib/series-link";
import { createPublicClient } from "@/lib/supabase/public";
import { refreshAtNextScheduledPost } from "@/lib/scheduled";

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
  /** The published series it's in, the one it joined first first. */
  series: SeriesRef[];
  /** Published posts written in the admin that include it. */
  posts: { title: string; slug: string }[];
};

export type SeriesRef = { title: string; slug: string };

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

/** Where an artwork or post is in one of its series. */
export type SeriesPlace = { series: Series; index: number };

/** An entry's page, opened from this series. */
export const entryHref = (entry: SeriesEntry, seriesSlug: string) =>
  entry.kind === "art" ? artInSeriesHref(entry.slug, seriesSlug) : postInSeriesHref(entry.slug, seriesSlug);

/** The series of a piece or post, with when it joined each. Clean up with `seriesOf`. */
export const SERIES_OF = "series_items(added_at, series(title, slug, published))";

const ITEM_FIELDS = `id, title, slug, category, image_path, thumb_path, image_width, image_height, description, made_on, ${SERIES_OF}, posts(title, slug, published)`;

const SERIES_ENTRIES = `series_items(position, pinned, artworks(${ITEM_FIELDS}, published, created_at), posts(id, title, slug, excerpt, thumb_path, published, created_at))`;

export async function getArtPage(
  category: Category,
  page: number,
): Promise<{ items: ArtItem[]; totalPages: number; total: number }> {
  "use cache";
  cacheTag("art");
  cacheLife("days");
  await refreshAtNextScheduledPost();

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
  return { items: (data ?? []).map(toArtItem), totalPages: pagesFor(count), total: count ?? 0 };
}

/** Every published piece (or every one in a category), newest first, for the full-screen viewer. */
export async function getAllArt(category?: Category): Promise<ArtItem[]> {
  "use cache";
  cacheTag("art");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  let query = createPublicClient().from("artworks").select(ITEM_FIELDS).eq("published", true);
  if (category) query = query.eq("category", category);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toArtItem);
}

/** These published pieces, in the order of `ids`. */
export async function getArtByIds(ids: string[]): Promise<ArtItem[]> {
  "use cache";
  cacheTag("art");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  if (!ids.length) return [];
  const { data, error } = await createPublicClient()
    .from("artworks")
    .select(ITEM_FIELDS)
    .eq("published", true)
    .in("id", ids);
  if (error) throw new Error(error.message);
  const byId = new Map(data.map(toArtItem).map((a) => [a.id, a]));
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
    thumb_path: a.thumb_path,
    image_width: a.image_width,
    image_height: a.image_height,
    hasPage: true,
    ...shorten(a.description),
    date: formatArtDate(a.made_on),
    series: a.series,
    posts: a.posts,
  }));
}

/** The same for a series, where posts are shown as a card. */
export function toSeriesViewerItems(entries: SeriesEntry[], seriesSlug: string): ViewerItem[] {
  return entries.flatMap((e): ViewerItem[] =>
    e.kind === "art"
      ? toViewerItems([e]).map((item) => ({ ...item, inSeries: seriesSlug }))
      : [{ kind: "post", id: e.id, title: e.title, slug: e.slug, excerpt: e.excerpt, thumb_path: e.thumb_path, inSeries: seriesSlug }],
  );
}

type ViewerSource = Omit<ArtItem, "category" | "thumb_path"> & { thumb_path?: string | null };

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
  await refreshAtNextScheduledPost();

  const { data, error } = await createPublicClient()
    .from("artworks")
    .select(`${ITEM_FIELDS}, created_at`)
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && { ...toArtItem(data), created_at: data.created_at };
}

/** The pieces before (newer) and after (older) this one in the same category. */
export async function getNeighbors(
  art: Pick<Artwork, "category" | "created_at">,
): Promise<{ newer: ArtItem | null; older: ArtItem | null }> {
  "use cache";
  cacheTag("art");
  cacheLife("days");
  await refreshAtNextScheduledPost();

  const supabase = createPublicClient();
  const base = () =>
    supabase.from("artworks").select(ITEM_FIELDS).eq("published", true).eq("category", art.category).limit(1);
  const [newer, older] = await Promise.all([
    base().gt("created_at", art.created_at).order("created_at", { ascending: true }).maybeSingle(),
    base().lt("created_at", art.created_at).order("created_at", { ascending: false }).maybeSingle(),
  ]);
  return { newer: newer.data ? toArtItem(newer.data) : null, older: older.data ? toArtItem(older.data) : null };
}

export async function getSeriesList(): Promise<SeriesSummary[]> {
  "use cache";
  cacheTag("art", "posts");
  cacheLife("days");
  await refreshAtNextScheduledPost();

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
  await refreshAtNextScheduledPost();

  const { data, error } = await createPublicClient()
    .from("series")
    .select(`title, slug, description, cover_path, is_story, ${SERIES_ENTRIES}`)
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && toSeries(data as unknown as SeriesRow);
}

/** Where an artwork or post is in each of its (published) series, the one it joined first first. */
export async function getSeriesPlaces(item: { id: string; series: { slug: string }[] }): Promise<SeriesPlace[]> {
  const all = await Promise.all(item.series.map((s) => getSeriesBySlug(s.slug)));
  return all.flatMap((series) => {
    const index = series ? series.entries.findIndex((e) => e.id === item.id) : -1;
    return series && index >= 0 ? [{ series, index }] : [];
  });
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

/** A joined row: the database client can't tell one from a list. */
const one = <T>(raw: T | T[] | null | undefined): T | null => (Array.isArray(raw) ? (raw[0] ?? null) : (raw ?? null));

type SeriesOfRow = { added_at: string; series: unknown }[] | null | undefined;

/** The published series from SERIES_OF, the one it joined first first. Hidden series come back empty (RLS). */
export function seriesOf(rows: SeriesOfRow): SeriesRef[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.added_at.localeCompare(b.added_at))
    .flatMap((row) => {
      const series = one(row.series as SeriesRef & { published: boolean });
      return series?.published ? [{ title: series.title, slug: series.slug }] : [];
    });
}

type ArtRow = Omit<ArtItem, "series" | "posts"> & {
  series_items?: SeriesOfRow;
  posts: { title: string; slug: string; published: boolean }[] | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped database client
function toArtItem(raw: any): ArtItem {
  const { series_items, posts, ...art } = raw as ArtRow & { published?: boolean; created_at?: string };
  delete art.published;
  delete art.created_at;
  return {
    ...art,
    series: seriesOf(series_items),
    // RLS already hides drafts from visitors, but filter anyway.
    posts: (posts ?? []).filter((p) => p.published).map(({ title, slug }) => ({ title, slug })),
  };
}

type PostEntryRow = Omit<Extract<SeriesEntry, { kind: "post" }>, "kind"> & { published: boolean; created_at: string };
type SeriesRow = {
  title: string;
  slug: string;
  description: string | null;
  cover_path: string | null;
  is_story: boolean;
  series_items:
    | { position: number | null; pinned: boolean; artworks: unknown; posts: unknown }[]
    | null;
};

function toSeries(row: SeriesRow): Series {
  type Placed = SeriesOrderFields & { entry: SeriesEntry };
  // Pieces visitors can't see (drafts, scheduled posts) come back empty.
  const placed = (row.series_items ?? []).flatMap((item): Placed[] => {
    const order = { series_pinned: item.pinned, series_position: item.position };
    const art = one(item.artworks as (ArtRow & { published: boolean; created_at: string }) | null);
    if (art?.published) return [{ ...order, created_at: art.created_at, entry: { ...toArtItem(art), kind: "art" } }];
    const post = one(item.posts as PostEntryRow | null);
    if (post?.published) {
      const { id, title, slug, excerpt, thumb_path } = post;
      return [{ ...order, created_at: post.created_at, entry: { kind: "post", id, title, slug, excerpt, thumb_path } }];
    }
    return [];
  });
  const entries = inSeriesOrder(placed, row.is_story).map((p) => p.entry);
  return {
    title: row.title,
    slug: row.slug,
    description: row.description,
    isStory: row.is_story,
    coverPath: row.cover_path ?? entries.find((e) => e.thumb_path)?.thumb_path ?? null,
    entries,
  };
}
