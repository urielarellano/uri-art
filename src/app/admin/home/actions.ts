"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { normalizeHomeSections, type HomeSection } from "@/lib/home-sections";
import { isUploadedImagePath } from "@/lib/images/paths";
import type { UploadedImage } from "@/lib/images/upload";
import { MEDIA_BUCKET } from "@/lib/supabase/env";

export type ActionState = { error?: string; message?: string };

export async function saveCurrent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  // "post:<id>", "art:<id>", "series:<id>", or empty for no link. Only one is kept.
  const [kind, id] = String(formData.get("link") ?? "").split(":");
  const link = {
    post_id: kind === "post" && id ? id : null,
    artwork_id: kind === "art" && id ? id : null,
    series_id: kind === "series" && id ? id : null,
  };
  const fields = {
    title: String(formData.get("title") ?? "").trim(),
    body: String(formData.get("body") ?? "").trim(),
    updated_at: new Date().toISOString(),
  };
  const label = String(formData.get("link_label") ?? "").trim();
  let { error } = await supabase.from("current_note").update({ ...fields, ...link, link_label: label }).eq("id", 1);
  // Before the settings SQL adds the art, series and link text columns, only post links can be saved.
  if (error?.code === "PGRST204" || error?.code === "42703") {
    if (kind === "art" || kind === "series" || label) {
      return { error: "Linking to art or a series, and your own link text, need the latest supabase/add-site-settings.sql. Run it in Supabase, then save again." };
    }
    ({ error } = await supabase.from("current_note").update({ ...fields, post_id: link.post_id }).eq("id", 1));
  }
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

/** At most this many emojis (the row wraps onto a second line on phones). */
const MAX_REACTIONS = 10;

/** Save the emojis visitors can react with. Typed in one box, any spacing; empty turns reactions off. */
export async function saveReactionEmojis(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const typed = String(formData.get("emojis") ?? "");
  // One entry per visible character, so emojis made of several parts (👍🏽, ❤️‍🔥) stay whole.
  const parts = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(typed)]
    .map((s) => s.segment)
    .filter((s) => !/^[\s,]+$/.test(s));
  const notEmoji = parts.find((s) => !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s));
  if (notEmoji) return { error: `"${notEmoji}" isn't an emoji. Use only emojis, separated by spaces.` };
  const emojis = [...new Set(parts)];
  if (emojis.length > MAX_REACTIONS) return { error: `At most ${MAX_REACTIONS} emojis.` };

  const { error } = await supabase
    .from("site_settings")
    .update({ reaction_emojis: emojis, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { error: error.message };
  updateTag("settings");
  return { message: emojis.length ? "Saved. Visitors can react with these now." : "Saved. Reactions are turned off." };
}

/** Save which home page sections show, and their order. */
export async function saveHomeSections(sections: HomeSection[]): Promise<{ error?: string }> {
  const { supabase } = await requireAdmin();
  const clean = normalizeHomeSections(sections);
  const { error } = await supabase
    .from("site_settings")
    .update({ home_sections: clean, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { error: error.message };
  updateTag("settings");
  return {};
}
