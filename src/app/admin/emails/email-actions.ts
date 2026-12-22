"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { cleanBlocks, isEmptyEmail, resolveWeeklyBlocks, type EmailBlock, type WeeklyItem } from "@/lib/email/blocks";
import { processEmailQueue, loadEmailSettings } from "@/lib/email/queue";
import { latestSlot, loadWeeklySettings, weeklyItems, type WeeklySettings } from "@/lib/email/weekly";
import { renderEmail } from "@/lib/email/render";
import { sendEmail } from "@/lib/email/send";
import { LIBRARY_SERIES, toLibraryItem, type LibraryItem } from "@/lib/library";
import { siteUrl } from "@/lib/site-url";
import { createSecretClient } from "@/lib/supabase/secret";
import { isTimeZone, zonedTimeToDate } from "@/lib/timezone";

export type ActionState = { error?: string; message?: string };
const NOT_SET_UP = "Not set up yet: run supabase/2026-12-email-compose.sql in the Supabase SQL editor first.";
const isMissingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "PGRST204" || code === "42703";

/** A piece of art or a post, for picking into an email. */
export type EmailPiece = LibraryItem & {
  slug: string;
  /** Art: the description; posts: the summary. May be empty. */
  summary: string;
  /** The large image (art only), for putting the picture itself in an email. */
  imagePath: string | null;
};

/** Published art and posts to pick from when writing an email. */
export async function listEmailPieces(): Promise<EmailPiece[]> {
  const { supabase } = await requireAdmin();
  const [art, posts] = await Promise.all([
    supabase
      .from("artworks")
      .select(`id, title, slug, category, thumb_path, image_path, description, published, made_on, created_at, ${LIBRARY_SERIES}`)
      .eq("published", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("posts")
      .select(`id, title, slug, excerpt, thumb_path, published, published_at, created_at, ${LIBRARY_SERIES}`)
      .eq("published", true)
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false }),
  ]);
  return [
    ...(art.data ?? []).map((a) => ({
      ...toLibraryItem("art", a),
      slug: a.slug as string,
      summary: ((a.description as string | null) ?? "").trim(),
      imagePath: a.image_path as string,
    })),
    ...(posts.data ?? []).map((p) => ({
      ...toLibraryItem("post", p),
      slug: p.slug as string,
      summary: ((p.excerpt as string | null) ?? "").trim(),
      imagePath: null,
    })),
  ];
}

/** Starts an empty draft and opens it. */
export async function createEmail(): Promise<void> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from("emails").insert({}).select("id").single();
  if (error) throw new Error(isMissingTable(error.code) ? NOT_SET_UP : error.message);
  redirect(`/admin/emails/${data.id}`);
}

/** Saves the subject and blocks. Sent emails can't be changed. */
export async function saveEmail(id: string, subject: string, preheader: string, blocks: unknown): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("emails")
    .update({ subject: String(subject ?? "").slice(0, 300), preheader: String(preheader ?? "").slice(0, 200), blocks: cleanBlocks(blocks), updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["draft", "scheduled"])
    .select("id");
  if (error) return { error: error.message };
  if (!data.length) return { error: "This email is already being sent, so it can't be changed." };
  return { message: "Saved." };
}

/** Sends one copy, as it would look to a subscriber without a name, to the address you log in with. */
export async function sendTestEmail(subject: string, preheader: string, blocks: unknown): Promise<ActionState> {
  const { supabase, email: to } = await requireAdmin();
  if (!to) return { error: "Couldn't tell which address you're logged in with." };
  const settings = await loadEmailSettings(supabase);
  const rendered = renderEmail({
    subject: `[Test] ${subject}`,
    preheader,
    blocks: resolveWeeklyBlocks(cleanBlocks(blocks), await currentWeeklyItems(supabase)),
    footer: settings.footer,
    fallbackName: settings.fallbackName,
    siteUrl: siteUrl(),
    to: { firstName: "", unsubscribeUrl: null },
  });
  const result = await sendEmail({ to, subject: rendered.subject, html: rendered.html, text: rendered.text });
  return result.error ? { error: result.error } : { message: `Test sent to ${to}.` };
}

/** What the weekly update would include if it went out right now: published since the last update. */
async function currentWeeklyItems(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"]): Promise<WeeklyItem[]> {
  const weekly = await loadWeeklySettings(supabase);
  return weeklyItems(supabase, weekly.anchor, new Date().toISOString());
}

/** For the weekly update's editor: what's new since the last update. */
export async function listWeeklyItems(): Promise<WeeklyItem[]> {
  const { supabase } = await requireAdmin();
  return currentWeeklyItems(supabase);
}

/** "Hold this week": the next send time passes without an email; what's new rolls into the one after. */
export async function setWeeklyHeld(id: string, held: boolean): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("emails").update({ weekly_held: held }).eq("id", id).eq("kind", "weekly").eq("status", "draft");
  if (error) return { error: error.message };
  revalidatePath("/admin/emails");
  return {};
}

async function sendable(id: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from("emails").select("id, subject, blocks, status").eq("id", id).maybeSingle();
  if (error) return { supabase, error: error.message };
  if (!data) return { supabase, error: "This email no longer exists." };
  if (data.status !== "draft" && data.status !== "scheduled") return { supabase, error: "This email has already gone out." };
  if (!String(data.subject).trim()) return { supabase, error: "Add a subject first." };
  if (isEmptyEmail(cleanBlocks(data.blocks))) return { supabase, error: "The email is empty." };
  return { supabase };
}

/** Send now: queued for this minute, and the first emails go out right away. */
export async function sendNow(id: string): Promise<ActionState> {
  const check = await sendable(id);
  if (check.error) return { error: check.error };
  const { error } = await check.supabase!
    .from("emails")
    .update({ status: "scheduled", scheduled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { error: error.message };
  after(async () => {
    await processEmailQueue();
    revalidatePath(`/admin/emails/${id}`);
  });
  revalidatePath("/admin/emails");
  return { message: "Sending…" };
}

/** `local` is a time on the wall clock of the time zone set in Email settings, like "2026-12-24T09:30". */
export async function scheduleEmail(id: string, local: string): Promise<ActionState> {
  const check = await sendable(id);
  if (check.error) return { error: check.error };
  const settings = await loadEmailSettings(check.supabase!);
  const at = zonedTimeToDate(local, settings.timezone);
  if (!at) return { error: "That date and time doesn't look right." };
  if (at.getTime() <= Date.now() + 60_000) return { error: "Pick a time in the future." };
  const { error } = await check.supabase!.from("emails").update({ status: "scheduled", scheduled_at: at.toISOString() }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/emails");
  return { message: "Scheduled." };
}

export async function unscheduleEmail(id: string): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("emails")
    .update({ status: "draft", scheduled_at: null })
    .eq("id", id)
    .eq("status", "scheduled")
    .select("id");
  if (error) return { error: error.message };
  if (!data.length) return { error: "It's already being sent." };
  revalidatePath("/admin/emails");
  return {};
}

/** Puts every failed recipient of a sent email back in the queue. */
export async function retryFailed(id: string): Promise<ActionState> {
  await requireAdmin();
  const secret = createSecretClient();
  if (!secret) return { error: "SUPABASE_SECRET_KEY isn't set." };
  const { data, error } = await secret
    .from("email_recipients")
    .update({ status: "pending", error: null })
    .eq("email_id", id)
    .eq("status", "failed")
    .select("id");
  if (error) return { error: error.message };
  if (data.length) {
    await secret.from("emails").update({ status: "sending", sent_at: null }).eq("id", id);
    after(async () => {
      await processEmailQueue();
      revalidatePath(`/admin/emails/${id}`);
    });
  }
  revalidatePath(`/admin/emails/${id}`);
  return { message: data.length ? `Trying ${data.length} again…` : "Nothing to retry." };
}

export async function deleteEmail(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("emails").delete().eq("id", id);
  if (error) throw new Error(error.message);
  redirect("/admin/emails");
}

/** Time zone, name fallback word and the end-of-email note. */
export async function saveEmailSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const timezone = String(formData.get("timezone") ?? "");
  const fallback = String(formData.get("fallback") ?? "").trim();
  const footer = String(formData.get("footer") ?? "").trim();
  if (!isTimeZone(timezone)) return { error: "Pick a time zone from the list." };
  if (!fallback || fallback.length > 40) return { error: "The fallback word needs 1 to 40 characters." };
  if (footer.length > 2000) return { error: "The end-of-email note is too long (2,000 characters max)." };

  const weeklyOn = formData.get("weekly_on") === "on";
  const weeklyDay = Number(formData.get("weekly_day"));
  const weeklyHour = Number(formData.get("weekly_hour"));
  const weeklySubject = String(formData.get("weekly_subject") ?? "").trim();
  if (!Number.isInteger(weeklyDay) || weeklyDay < 0 || weeklyDay > 6) return { error: "Pick a day for the weekly update." };
  if (!Number.isInteger(weeklyHour) || weeklyHour < 0 || weeklyHour > 23) return { error: "Pick an hour for the weekly update." };
  if (!weeklySubject || weeklySubject.length > 300) return { error: "The weekly update's subject needs 1 to 300 characters." };

  // Turning the weekly update on, or moving its time: the send time that has just passed isn't sent
  // late, and (when turning on) only what's published from now on is announced.
  const before = await loadWeeklySettings(supabase);
  const next: WeeklySettings = { ...before, on: weeklyOn, day: weeklyDay, hour: weeklyHour, timezone };
  const scheduleChanged = before.day !== weeklyDay || before.hour !== weeklyHour || before.timezone !== timezone;
  const weeklyState: Record<string, unknown> = {};
  if (weeklyOn && (!before.on || scheduleChanged)) weeklyState.weekly_last_slot = latestSlot(next).toISOString();
  if (weeklyOn && !before.on) weeklyState.weekly_anchor = new Date().toISOString();

  const { error } = await supabase
    .from("site_settings")
    .update({
      email_timezone: timezone,
      email_name_fallback: fallback,
      email_footer: footer,
      weekly_on: weeklyOn,
      weekly_day: weeklyDay,
      weekly_hour: weeklyHour,
      weekly_subject: weeklySubject,
      ...weeklyState,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) return { error: isMissingTable(error.code) ? NOT_SET_UP : error.message };
  revalidatePath("/admin/emails");
  return { message: "Saved." };
}

export type { EmailBlock };
