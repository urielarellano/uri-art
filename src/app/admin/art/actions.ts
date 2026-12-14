"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/auth";
import { isUploadedImagePath } from "@/lib/images/paths";
import { slugify } from "@/lib/slug";
import { MEDIA_BUCKET } from "@/lib/supabase/env";
import { clearThumbnailsUsing, deleteUploadedCover } from "@/lib/thumbnails";

export type ActionState = { error?: string; message?: string };

export type NewArtwork = {
  title: string;
  category: "sketch" | "finished";
  seriesId: string | null;
  description: string;
  madeOn: string | null;
  published: boolean;
  imagePath: string;
  thumbPath: string;
  width: number;
  height: number;
};

const CATEGORIES = new Set(["sketch", "finished"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** These are pages under /art, so no piece may use them as its URL name. */
const RESERVED_SLUGS = new Set(["finished", "sketches", "series", "page"]);

/** Called by the upload form once per picture, after the browser uploaded the files. */
export async function createArtwork(input: NewArtwork): Promise<{ id?: string; error?: string }> {
  const { supabase } = await requireAdmin();
  if (!CATEGORIES.has(input.category)) return { error: "Pick sketch or finished." };
  if (!isUploadedImagePath(input.imagePath, "art") || !isUploadedImagePath(input.thumbPath, "art")) {
    return { error: "Bad image path." };
  }
  if (input.madeOn && !DATE.test(input.madeOn)) return { error: "Bad date." };

  const title = input.title.trim();
  const { data, error } = await supabase
    .from("artworks")
    .insert({
      title,
      slug: await uniqueSlug(supabase, slugify(title || "untitled")),
      category: input.category,
      series_id: input.seriesId || null,
      description: input.description.trim() || null,
      made_on: input.madeOn || null,
      published: input.published,
      image_path: input.imagePath,
      thumb_path: input.thumbPath,
      image_width: Math.round(input.width) || null,
      image_height: Math.round(input.height) || null,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  updateTag("art");
  return { id: data.id };
}

export async function updateArtwork(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const title = String(formData.get("title") ?? "").trim();
  const category = String(formData.get("category"));
  const madeOn = String(formData.get("made_on") ?? "");
  if (!CATEGORIES.has(category)) return { error: "Pick sketch or finished." };
  if (madeOn && !DATE.test(madeOn)) return { error: "Bad date." };

  const slugInput = slugify(String(formData.get("slug") ?? "") || title || "untitled");
  if (RESERVED_SLUGS.has(slugInput)) return { error: `"${slugInput}" is reserved. Pick another URL name.` };
  const seriesId = String(formData.get("series_id") ?? "") || null;
  const { data: existing } = await supabase.from("artworks").select("series_id").eq("id", id).single();
  const { error } = await supabase
    .from("artworks")
    .update({
      title,
      slug: slugInput,
      category,
      series_id: seriesId,
      // Its place and pin belong to the old series.
      ...(existing?.series_id !== seriesId && { series_position: null, series_pinned: false }),
      description: String(formData.get("description") ?? "").trim() || null,
      made_on: madeOn || null,
      published: formData.get("published") === "on",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) {
    return { error: error.code === "23505" ? "Another piece already uses that URL name." : error.message };
  }
  updateTag("art");
  return { message: "Saved." };
}

export async function deleteArtwork(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: art } = await supabase.from("artworks").select("image_path, thumb_path").eq("id", id).single();
  if (art) {
    const paths = [art.image_path, art.thumb_path].filter((p): p is string => Boolean(p));
    await supabase.storage.from(MEDIA_BUCKET).remove(paths);
    await supabase.from("artworks").delete().eq("id", id);
    await clearThumbnailsUsing(supabase, paths);
  }
  updateTag("art");
  updateTag("posts"); // Posts can include it, or use it as their thumbnail.
  redirect("/admin/art");
}

export async function createSeries(title: string): Promise<{ id?: string; title?: string; error?: string }> {
  const { supabase } = await requireAdmin();
  const clean = title.trim();
  if (!clean) return { error: "Give the series a name." };
  const { data, error } = await supabase
    .from("series")
    .insert({ title: clean, slug: await uniqueSeriesSlug(supabase, slugify(clean)), published: true })
    .select("id, title")
    .single();
  if (error) return { error: error.message };
  updateTag("art");
  return data;
}

export async function updateSeries(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: "Give the series a name." };
  const { error } = await supabase
    .from("series")
    .update({
      title,
      slug: slugify(String(formData.get("slug") ?? "") || title),
      description: String(formData.get("description") ?? "").trim() || null,
      is_story: formData.get("is_story") === "on",
      published: formData.get("published") === "on",
    })
    .eq("id", id);
  if (error) {
    return { error: error.code === "23505" ? "Another series already uses that URL name." : error.message };
  }
  updateTag("art");
  return { message: "Saved." };
}

/** Delete a series. Its pieces and posts stay; they just aren't in a series anymore. */
export async function deleteSeries(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: series } = await supabase.from("series").select("cover_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("series").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await deleteUploadedCover(supabase, series?.cover_path);
  updateTag("art");
  redirect("/admin/series");
}

// ---------- internals ----------

async function uniqueSlug(supabase: SupabaseClient, base: string): Promise<string> {
  const { data } = await supabase.from("artworks").select("slug").like("slug", `${base}%`);
  return firstFree(base, new Set([...(data ?? []).map((r) => r.slug), ...RESERVED_SLUGS]));
}

async function uniqueSeriesSlug(supabase: SupabaseClient, base: string): Promise<string> {
  const { data } = await supabase.from("series").select("slug").like("slug", `${base}%`);
  return firstFree(base, new Set((data ?? []).map((r) => r.slug)));
}

function firstFree(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
