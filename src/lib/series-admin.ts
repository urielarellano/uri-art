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

/**
 * Put an existing artwork or post into a series. Its place and pin belong to
 * its old series, so they're reset when the series changes.
 */
export async function moveToSeries(
  supabase: SupabaseClient,
  table: "artworks" | "posts",
  id: string,
  seriesId: string,
): Promise<{ error?: string }> {
  const { data: current, error: readError } = await supabase.from(table).select("series_id").eq("id", id).single();
  if (readError) return { error: readError.message };
  if (current.series_id === seriesId) return {};
  const { error } = await supabase
    .from(table)
    .update({ series_id: seriesId, series_position: null, series_pinned: false })
    .eq("id", id);
  return error ? { error: error.message } : {};
}
