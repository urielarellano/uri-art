import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Public reads of published art. Cached, and refreshed whenever art changes
 * in the admin (the admin actions call updateTag("art")).
 *
 * Order: newest upload first for now. Drag-to-reorder comes later
 * (artworks.sort_order is already in the schema).
 */

export const ART_PER_PAGE = 24;

export type Category = "sketch" | "finished";

export type ArtItem = {
  id: string;
  title: string;
  slug: string;
  category: Category;
  thumb_path: string | null;
  image_width: number | null;
  image_height: number | null;
};

export type Artwork = ArtItem & {
  description: string | null;
  image_path: string;
  made_on: string | null;
  created_at: string;
  series: { title: string; slug: string } | null;
};

export type SeriesSummary = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  cover: ArtItem | null;
  count: number;
};

const ITEM_FIELDS = "id, title, slug, category, thumb_path, image_width, image_height";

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
  return { items: (data ?? []) as ArtItem[], totalPages: pagesFor(count), total: count ?? 0 };
}

export async function getArtworkBySlug(slug: string): Promise<Artwork | null> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("artworks")
    .select(`${ITEM_FIELDS}, description, image_path, made_on, created_at, series(title, slug, published)`)
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const series = one(data.series as SeriesRow | SeriesRow[] | null);
  return { ...(data as unknown as Artwork), series: series?.published ? { title: series.title, slug: series.slug } : null };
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
  return { newer: (newer.data as ArtItem) ?? null, older: (older.data as ArtItem) ?? null };
}

export async function getSeriesList(): Promise<SeriesSummary[]> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("series")
    .select(`id, title, slug, description, sort_order, artworks(${ITEM_FIELDS}, published, created_at)`)
    .eq("published", true)
    .order("sort_order")
    .order("title");
  if (error) throw new Error(error.message);

  return (data ?? [])
    .map((s) => {
      const items = publishedNewestFirst(s.artworks as ArtRow[]);
      return { id: s.id, title: s.title, slug: s.slug, description: s.description, cover: items[0] ?? null, count: items.length };
    })
    .filter((s) => s.count > 0);
}

export async function getSeriesBySlug(
  slug: string,
): Promise<{ title: string; slug: string; description: string | null; items: ArtItem[] } | null> {
  "use cache";
  cacheTag("art");
  cacheLife("days");

  const { data, error } = await createPublicClient()
    .from("series")
    .select(`title, slug, description, artworks(${ITEM_FIELDS}, published, created_at)`)
    .eq("published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { title: data.title, slug: data.slug, description: data.description, items: publishedNewestFirst(data.artworks as ArtRow[]) };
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

type SeriesRow = { title: string; slug: string; published: boolean };
type ArtRow = ArtItem & { published: boolean; created_at: string };

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/** Embedded rows: RLS already hides drafts from visitors, but filter anyway. */
function publishedNewestFirst(rows: ArtRow[] | null): ArtItem[] {
  return (rows ?? [])
    .filter((r) => r.published)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => ({
      id: r.id,
      title: r.title,
      slug: r.slug,
      category: r.category,
      thumb_path: r.thumb_path,
      image_width: r.image_width,
      image_height: r.image_height,
    }));
}
