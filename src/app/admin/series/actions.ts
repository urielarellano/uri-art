"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";

export type SeriesItemRef = { kind: "art" | "post"; id: string };
type Result = { error?: string };

const tableFor = (kind: SeriesItemRef["kind"]) => (kind === "post" ? "posts" : "artworks");

/** Add existing art and posts. An item is in one series at a time, so this moves it. */
export async function addToSeries(seriesId: string, items: SeriesItemRef[]): Promise<Result> {
  const { supabase } = await requireAdmin();
  for (const kind of ["art", "post"] as const) {
    const ids = items.filter((i) => i.kind === kind).map((i) => i.id);
    if (!ids.length) continue;
    const { error } = await supabase
      .from(tableFor(kind))
      .update({ series_id: seriesId, series_position: null, series_pinned: false })
      .in("id", ids);
    if (error) return { error: error.message };
  }
  updateTag("art");
  return {};
}

/** Take an item out of its series. The artwork or post itself is kept. */
export async function removeFromSeries({ kind, id }: SeriesItemRef): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from(tableFor(kind))
    .update({ series_id: null, series_position: null, series_pinned: false })
    .eq("id", id);
  if (error) return { error: error.message };
  updateTag("art");
  return {};
}

export async function setSeriesPinned({ kind, id }: SeriesItemRef, pinned: boolean): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from(tableFor(kind)).update({ series_pinned: pinned }).eq("id", id);
  if (error) return { error: error.message };
  updateTag("art");
  return {};
}

/** Save the order; `ids` is every item in the series, first to last. */
export async function saveSeriesOrder(seriesId: string, ids: string[]): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("set_series_order", { target_series: seriesId, item_ids: ids });
  if (error) return { error: error.message };
  updateTag("art");
  return {};
}
