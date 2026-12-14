import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NEW_SERIES } from "@/lib/series";
import { slugify } from "@/lib/slug";

/** Make a published series. Returns its id and title, or an error to show. */
export async function insertSeries(
  supabase: SupabaseClient,
  title: string,
  { isStory = false }: { isStory?: boolean } = {},
): Promise<{ id?: string; title?: string; error?: string }> {
  const clean = title.trim();
  if (!clean) return { error: "Give the series a name." };
  const { data, error } = await supabase
    .from("series")
    .insert({ title: clean, slug: await uniqueSeriesSlug(supabase, slugify(clean)), published: true, is_story: isStory })
    .select("id, title")
    .single();
  if (error) return { error: error.message };
  return data;
}

/**
 * Read a series picker (fields `series_id` and `new_series`) from a form,
 * making the new series if one was asked for. `seriesId` is null for "None".
 */
export async function seriesFromForm(
  supabase: SupabaseClient,
  formData: FormData,
  options?: { isStory?: boolean },
): Promise<{ seriesId: string | null; created?: boolean; error?: string }> {
  const choice = String(formData.get("series_id") ?? "");
  if (choice !== NEW_SERIES) return { seriesId: choice || null };
  const made = await insertSeries(supabase, String(formData.get("new_series") ?? ""), options);
  return made.id ? { seriesId: made.id, created: true } : { seriesId: null, error: made.error };
}

async function uniqueSeriesSlug(supabase: SupabaseClient, base: string): Promise<string> {
  const { data } = await supabase.from("series").select("slug").like("slug", `${base}%`);
  const taken = new Set((data ?? []).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

export type ItemKind = "art" | "post";

/** The series_items column that points at this kind of item. */
export const itemColumn = (kind: ItemKind) => (kind === "post" ? "post_id" : "artwork_id");

/**
 * Put artworks or posts into a series (they stay in any others). Ones already in
 * it keep their place. New ones start without a place: first in a collection,
 * last in a story (see lib/series.ts).
 */
export async function joinSeries(
  supabase: SupabaseClient,
  seriesId: string,
  kind: ItemKind,
  ids: string[],
): Promise<{ error?: string }> {
  if (!ids.length) return {};
  const column = itemColumn(kind);
  const { error } = await supabase
    .from("series_items")
    .upsert(
      ids.map((id) => ({ series_id: seriesId, [column]: id })),
      { onConflict: `series_id,${column}`, ignoreDuplicates: true },
    );
  return error ? { error: error.message } : {};
}

/** Select with an artwork or post in the admin: its series (hidden ones too), with when it joined each. */
export const ITEM_SERIES = "series_items(added_at, series(id, title, slug, published))";

/** Its series from ITEM_SERIES, the one it joined first first. */
export function seriesOfAdmin(rows: unknown): { id: string; title: string }[] {
  return [...((rows ?? []) as { added_at: string; series: unknown }[])]
    .sort((a, b) => a.added_at.localeCompare(b.added_at))
    .flatMap((row) => {
      const series = (Array.isArray(row.series) ? row.series[0] : row.series) as { id: string; title: string } | null;
      return series ? [{ id: series.id, title: series.title }] : [];
    });
}
