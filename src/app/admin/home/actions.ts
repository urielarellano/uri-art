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
      return { error: "Linking to art or a series, and your own link text, need the current_note columns in supabase/schema.sql." };
    }
    ({ error } = await supabase.from("current_note").update({ ...fields, post_id: link.post_id }).eq("id", 1));
  }
  if (error) return { error: error.message };
  const logProblem = await logToday(supabase);
  updateTag("home");
  return logProblem ? { error: `Saved, but ${logProblem[0].toLowerCase()}${logProblem.slice(1)}` } : { message: "Saved. The home page and today's Now log entry are updated." };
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
  // Today's entry takes the new image first, so the old file can go if nothing else uses it.
  await logToday(supabase);
  await removeHomeFiles(supabase, [image.thumbPath, old?.image_path]);
  updateTag("home");
  return {};
}

export async function removeCurrentImage(): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: old } = await supabase.from("current_note").select("image_path").eq("id", 1).single();
  await supabase.from("current_note").update({ image_path: null, image_width: null, image_height: null }).eq("id", 1);
  await logToday(supabase);
  await removeHomeFiles(supabase, [old?.image_path]);
  updateTag("home");
}

type Supabase = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

/**
 * Delete uploaded home images, except any still shown: the current thing and
 * Now log entries can share one image (an entry keeps the image it had).
 */
async function removeHomeFiles(supabase: Supabase, paths: (string | null | undefined)[]) {
  const candidates = paths.filter((p): p is string => isUploadedImagePath(p, "home"));
  if (!candidates.length) return;
  const [current, log] = await Promise.all([
    supabase.from("current_note").select("image_path").in("image_path", candidates),
    supabase.from("now_entries").select("image_path").in("image_path", candidates),
  ]);
  // When unsure whether a file is used, keep it. (A missing Now log table just means no entries.)
  const noLogTable = log.error?.code === "42P01" || log.error?.code === "PGRST205";
  if (current.error || (log.error && !noLogTable)) return;
  const used = new Set([...(current.data ?? []), ...(log.data ?? [])].map((r) => r.image_path));
  const unused = candidates.filter((p) => !used.has(p));
  if (unused.length) await supabase.storage.from(MEDIA_BUCKET).remove(unused);
}

/**
 * Keep the Now log in step with the current thing: every save updates today's
 * entry (UTC day, like dates on the site), or starts it with the first save of
 * the day. Earlier days' entries are never touched. An emptied current thing
 * drops today's entry, and a save that changed nothing since the newest entry
 * adds none. Returns a note if the log couldn't be updated.
 */
async function logToday(supabase: Supabase): Promise<string | undefined> {
  const { data: note, error } = await supabase.from("current_note").select("*").eq("id", 1).single();
  if (error) return `The Now log wasn't updated: ${error.message}`;
  const dayStart = new Date().toISOString().slice(0, 10) + "T00:00:00Z";
  // The newest entry: today's, if there is one.
  const { data: latest, error: readError } = await supabase
    .from("now_entries")
    .select("id, created_at, title, body, image_path, image_width, image_height, post_id, artwork_id, series_id, link_label")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const today = latest && new Date(latest.created_at).getTime() >= new Date(dayStart).getTime() ? latest : null;
  // Without the now_entries table (see supabase/schema.sql) there's no log to keep.
  if (readError) return readError.code === "42P01" || readError.code === "PGRST205" ? undefined : `The Now log wasn't updated: ${readError.message}`;

  const empty = !note.title && !note.body && !note.image_path;
  const entry = {
    title: note.title ?? "",
    body: note.body ?? "",
    image_path: note.image_path,
    image_width: note.image_width,
    image_height: note.image_height,
    post_id: note.post_id ?? null,
    artwork_id: note.artwork_id ?? null,
    series_id: note.series_id ?? null,
    link_label: note.link_label ?? "",
  };
  // Saved again without changes on a later day: nothing new to log.
  if (!today && latest && (Object.keys(entry) as (keyof typeof entry)[]).every((k) => latest[k] === entry[k])) return;
  const result = today
    ? empty
      ? await supabase.from("now_entries").delete().eq("id", today.id)
      : await supabase.from("now_entries").update(entry).eq("id", today.id)
    : empty
      ? null
      : await supabase.from("now_entries").insert(entry);
  if (result?.error) return `The Now log wasn't updated: ${result.error.message}`;
}

/** Remove one Now log entry (and its image, unless something else still shows it). */
export async function deleteNowEntry(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: entry } = await supabase.from("now_entries").select("image_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("now_entries").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await removeHomeFiles(supabase, [entry?.image_path]);
  updateTag("home");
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

const NO_PREVIEW_COLUMN = "Not set up yet: run supabase/2026-12-link-preview.sql in the Supabase SQL editor first.";

/** The link preview image (shown when the home page or a page without its own picture is shared). */
export async function setLinkPreview(image: UploadedImage): Promise<{ error?: string }> {
  const { supabase } = await requireAdmin();
  if (!isUploadedImagePath(image.imagePath, "site")) return { error: "Bad image path." };
  const { data: old, error: readError } = await supabase.from("site_settings").select("og_image_path").eq("id", 1).single();
  if (readError) return { error: readError.code === "42703" ? NO_PREVIEW_COLUMN : readError.message };
  const { error } = await supabase
    .from("site_settings")
    .update({ og_image_path: image.imagePath, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { error: error.message };
  if (isUploadedImagePath(old?.og_image_path, "site")) await supabase.storage.from(MEDIA_BUCKET).remove([old.og_image_path]);
  updateTag("settings");
  return {};
}

export async function removeLinkPreview(): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data: old } = await supabase.from("site_settings").select("og_image_path").eq("id", 1).single();
  const { error } = await supabase.from("site_settings").update({ og_image_path: null }).eq("id", 1);
  if (error) throw new Error(error.message);
  if (isUploadedImagePath(old?.og_image_path, "site")) await supabase.storage.from(MEDIA_BUCKET).remove([old.og_image_path]);
  updateTag("settings");
}
