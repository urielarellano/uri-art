"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { isUploadedImagePath } from "@/lib/images/paths";
import type { UploadedImage } from "@/lib/images/upload";
import { insertSeries, itemColumn, joinSeries } from "@/lib/series-admin";
import { deleteUploadedCover } from "@/lib/thumbnails";

export type SeriesItemRef = { kind: "art" | "post"; id: string };
type Result = { error?: string };

const tableFor = (kind: SeriesItemRef["kind"]) => (kind === "post" ? "posts" : "artworks");

/** Make an empty series from the "New series" form, then open it to fill it. */
export async function createEmptySeries(_prev: Result, formData: FormData): Promise<Result> {
  const { supabase } = await requireAdmin();
  const made = await insertSeries(supabase, String(formData.get("title") ?? ""), {
    isStory: formData.get("kind") === "story",
  });
  if (!made.id) return { error: made.error };
  updateTag("art");
  redirect(`/admin/series/${made.id}`);
}

/**
 * Add one artwork or post to a series from its own page: an existing series, or
 * a new one by name (a story for a post, a collection for art).
 */
export async function addItemToSeries(
  ref: SeriesItemRef,
  choice: { seriesId: string } | { newTitle: string },
): Promise<Result & { series?: { id: string; title: string } }> {
  const { supabase } = await requireAdmin();
  let series: { id: string; title: string } | undefined;
  if ("newTitle" in choice) {
    const made = await insertSeries(supabase, choice.newTitle, { isStory: ref.kind === "post" });
    if (!made.id) return { error: made.error };
    series = { id: made.id, title: made.title! };
  }
  const seriesId = series?.id ?? ("seriesId" in choice ? choice.seriesId : "");
  const done = await joinSeries(supabase, seriesId, ref.kind, [ref.id]);
  if (done.error) return { error: done.error };
  updateTag("art");
  updateTag("posts");
  return { series };
}

/** Add existing art and posts to a series. They stay in any other series too. */
export async function addToSeries(seriesId: string, items: SeriesItemRef[]): Promise<Result> {
  const { supabase } = await requireAdmin();
  for (const kind of ["art", "post"] as const) {
    const done = await joinSeries(supabase, seriesId, kind, items.filter((i) => i.kind === kind).map((i) => i.id));
    if (done.error) return done;
  }
  updateTag("art");
  updateTag("posts");
  return {};
}

/** Take an item out of one series. The artwork or post itself is kept, and so are its other series. */
export async function removeFromSeries(seriesId: string, { kind, id }: SeriesItemRef): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("series_items").delete().eq("series_id", seriesId).eq(itemColumn(kind), id);
  if (error) return { error: error.message };
  updateTag("art");
  updateTag("posts");
  return {};
}

export async function setSeriesPinned(seriesId: string, { kind, id }: SeriesItemRef, pinned: boolean): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("series_items")
    .update({ pinned })
    .eq("series_id", seriesId)
    .eq(itemColumn(kind), id);
  if (error) return { error: error.message };
  updateTag("art");
  updateTag("posts");
  return {};
}

/** Save the order; `ids` is every item in the series, first to last. */
export async function saveSeriesOrder(seriesId: string, ids: string[]): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("set_series_order", { target_series: seriesId, item_ids: ids });
  if (error) return { error: error.message };
  updateTag("art");
  updateTag("posts");
  return {};
}

/** Use a newly uploaded picture as the thumbnail. Only the small version is kept. */
export async function uploadSeriesCover(seriesId: string, image: UploadedImage): Promise<Result> {
  if (
    !isUploadedImagePath(image.imagePath, "series-covers") ||
    !isUploadedImagePath(image.thumbPath, "series-covers")
  ) {
    return { error: "Bad image path." };
  }
  const result = await saveCover(seriesId, image.thumbPath);
  if (!result.error) {
    const { supabase } = await requireAdmin();
    await deleteUploadedCover(supabase, image.imagePath);
  }
  return result;
}

/** Use the thumbnail of an artwork or post. */
export async function setSeriesCoverFrom(seriesId: string, { kind, id }: SeriesItemRef): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from(tableFor(kind)).select("thumb_path").eq("id", id).maybeSingle();
  if (!data?.thumb_path) return { error: "That one has no picture." };
  return saveCover(seriesId, data.thumb_path);
}

export async function removeSeriesCover(seriesId: string): Promise<void> {
  const { error } = await saveCover(seriesId, null);
  if (error) throw new Error(error);
}

async function saveCover(seriesId: string, path: string | null): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { data: old } = await supabase.from("series").select("cover_path").eq("id", seriesId).maybeSingle();
  const { error } = await supabase.from("series").update({ cover_path: path }).eq("id", seriesId);
  if (error) return { error: error.message };
  if (old?.cover_path !== path) await deleteUploadedCover(supabase, old?.cover_path);
  updateTag("art");
  return {};
}
