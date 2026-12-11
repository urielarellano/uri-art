"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { isUploadedImagePath } from "@/lib/images/paths";
import type { UploadedImage } from "@/lib/images/upload";
import { MEDIA_BUCKET } from "@/lib/supabase/env";

export type ActionState = { error?: string; message?: string };

export async function saveCurrent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("current_note")
    .update({
      title: String(formData.get("title") ?? "").trim(),
      body: String(formData.get("body") ?? "").trim(),
      post_id: String(formData.get("post_id") ?? "") || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) return { error: error.message };
  updateTag("home");
  return { message: "Saved. The home page is updated." };
}

/** The home box only uses the large version; the thumbnail is deleted right away. */
export async function setCurrentImage(image: UploadedImage): Promise<{ error?: string }> {
  const { supabase } = await requireAdmin();
  if (!isUploadedImagePath(image.imagePath, "home") || !isUploadedImagePath(image.thumbPath, "home")) {
    return { error: "Bad image path." };
  }
  const { data: old } = await supabase.from("current_note").select("image_path").eq("id", 1).single();
  const { error } = await supabase
    .from("current_note")
    .update({
      image_path: image.imagePath,
      image_width: Math.round(image.width) || null,
      image_height: Math.round(image.height) || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) return { error: error.message };
  await removeHomeFiles(supabase, [image.thumbPath, old?.image_path]);
  updateTag("home");
  return {};
}

export async function removeCurrentImage(): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: old } = await supabase.from("current_note").select("image_path").eq("id", 1).single();
  await supabase.from("current_note").update({ image_path: null, image_width: null, image_height: null }).eq("id", 1);
  await removeHomeFiles(supabase, [old?.image_path]);
  updateTag("home");
}

async function removeHomeFiles(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  paths: (string | null | undefined)[],
) {
  const safe = paths.filter((p): p is string => isUploadedImagePath(p, "home"));
  if (safe.length) await supabase.storage.from(MEDIA_BUCKET).remove(safe);
}
