import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ITEM_SERIES, seriesOfAdmin } from "@/lib/series-admin";

/** Art shown when admin Art opens, and then added by each "Load more". */
export const ADMIN_ART_FIRST_PAGE = 32;
export const ADMIN_ART_MORE = 40;

export type ArtFilters = {
  /** "" for both. */
  category: "" | "finished" | "sketch";
  /** A series id, or "". */
  series: string;
  /** "2026", or "". (Ignored when a month is set.) */
  year: string;
  /** "2026-12", or "". */
  month: string;
};

export type AdminArtTile = {
  id: string;
  title: string;
  category: string;
  published: boolean;
  thumb_path: string | null;
  /** Titles of the series it's in, the first one joined first. */
  series: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR = /^\d{4}$/;

/** Filters from the page's address or a form, with anything unexpected ignored. */
export function parseArtFilters(input: Record<string, unknown>): ArtFilters {
  const text = (key: string) => (typeof input[key] === "string" ? (input[key] as string) : "");
  const category = text("category");
  return {
    category: category === "finished" || category === "sketch" ? category : "",
    series: UUID.test(text("series")) ? text("series") : "",
    year: YEAR.test(text("year")) ? text("year") : "",
    month: MONTH.test(text("month")) ? text("month") : "",
  };
}

/** "2026-12" → the first day of that month and of the next; "2026" → of that year and the next. As "YYYY-MM-DD". */
function dateRange(period: string): [string, string] {
  if (YEAR.test(period)) return [`${period}-01-01`, `${Number(period) + 1}-01-01`];
  const [y, m] = period.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1));
  return [`${period}-01`, next.toISOString().slice(0, 10)];
}

/** A page of art for the admin grid (newest upload first), matching the filters. */
export async function queryAdminArt(
  supabase: SupabaseClient,
  filters: ArtFilters,
  offset: number,
  limit: number,
): Promise<{ tiles: AdminArtTile[]; total: number; error?: string }> {
  // In a series: an extra "match" copy of its series links, used only to filter (the normal one still lists all its series).
  const columns: string = `id, title, category, published, thumb_path, ${ITEM_SERIES}${filters.series ? ", match:series_items!inner(series_id)" : ""}`;
  let query = supabase
    .from("artworks")
    .select(columns, { count: "exact" })
    .order("created_at", { ascending: false });
  if (filters.series) query = query.eq("match.series_id", filters.series);
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.month || filters.year) {
    // Same date the library pickers use: when it was made, or else when it was uploaded.
    const [from, to] = dateRange(filters.month || filters.year);
    query = query.or(
      `and(made_on.gte.${from},made_on.lt.${to}),and(made_on.is.null,created_at.gte.${from}T00:00:00Z,created_at.lt.${to}T00:00:00Z)`,
    );
  }
  const start = Math.max(0, Math.floor(offset) || 0);
  const { data, count, error } = await query.range(start, start + limit - 1).returns<(Omit<AdminArtTile, "series"> & { series_items: unknown })[]>();
  // Asking for a page past the end is an error in Supabase; it just means there's nothing more.
  if (error?.code === "PGRST103") return { tiles: [], total: start };
  if (error) return { tiles: [], total: 0, error: error.message };
  return {
    total: count ?? 0,
    tiles: data.map((a) => ({
      id: a.id,
      title: a.title,
      category: a.category,
      published: a.published,
      thumb_path: a.thumb_path,
      series: seriesOfAdmin(a.series_items).map((s) => s.title),
    })),
  };
}

/** Every month with art in it, newest first ("2026-12"), for the month filter. */
export async function artMonths(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.from("artworks").select("made_on, created_at");
  const months = new Set((data ?? []).map((a) => String(a.made_on ?? a.created_at).slice(0, 7)));
  return [...months].sort().reverse();
}
