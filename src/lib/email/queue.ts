import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { siteUrl } from "@/lib/site-url";
import { unsubscribeLinks } from "@/lib/subscribers";
import { createSecretClient } from "@/lib/supabase/secret";
import { DEFAULT_TIMEZONE } from "@/lib/timezone";
import { cleanBlocks } from "./blocks";
import { renderEmail } from "./render";
import { runWeekly } from "./weekly";
import { sendEmail, sendEmailBatch, type Email } from "./send";

/**
 * The sending queue. Every email to the list has one `email_recipients` row per
 * person. processEmailQueue() (run every 5 minutes by Supabase, see
 * supabase/2026-12-email-cron.sql, and right after "Send now") sends what it can:
 *
 * - Resend's free plan allows 100 emails a day and 3,000 a month, so each run
 *   sends only what's left of the allowance. A longer list simply continues
 *   over the next days. (A little room is kept for confirmation emails.)
 * - Rows that fail for good are marked "failed" and can be retried from admin.
 *   Rows that fail because Resend is busy or unreachable just stay waiting.
 */

/** Emails to the list per rolling 24 hours (Resend's free limit is 100; confirmations and contact notices use the rest). */
export const DAILY_LIMIT = 90;
/** Emails to the list per rolling 30 days (the free limit is 3,000). */
export const MONTHLY_LIMIT = 2900;
const BATCH_SIZE = 25;
/** A run stops starting new batches after this long (the request may be cut off a little later). */
const TIME_BUDGET_MS = 45_000;
/** A row marked "sending" for longer than this is assumed to have been interrupted. */
const STALE_MS = 10 * 60 * 1000;

export type EmailSettings = { timezone: string; footer: string; fallbackName: string };

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = { timezone: DEFAULT_TIMEZONE, footer: "", fallbackName: "friend" };

/** Time zone, footer and name fallback from site_settings (defaults until the columns exist). */
export async function loadEmailSettings(supabase: SupabaseClient): Promise<EmailSettings> {
  const { data } = await supabase
    .from("site_settings")
    .select("email_timezone, email_footer, email_name_fallback")
    .eq("id", 1)
    .maybeSingle();
  if (!data) return DEFAULT_EMAIL_SETTINGS;
  return { timezone: data.email_timezone, footer: data.email_footer, fallbackName: data.email_name_fallback };
}

/** How many more list emails may go out right now, given the daily and monthly limits. */
export async function remainingAllowance(supabase: SupabaseClient): Promise<number> {
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const count = async (ms: number) => {
    const { count } = await supabase
      .from("email_recipients")
      .select("id", { count: "exact", head: true })
      .eq("status", "sent")
      .gte("sent_at", since(ms));
    return count ?? 0;
  };
  const [day, month] = await Promise.all([count(24 * 3600_000), count(30 * 24 * 3600_000)]);
  return Math.max(0, Math.min(DAILY_LIMIT - day, MONTHLY_LIMIT - month));
}

type EmailRow = { id: string; subject: string; preheader: string; blocks: unknown };
type RecipientRow = { id: string; subscriber_id: string | null; to_email: string; first_name: string; attempts: number };

export async function processEmailQueue(): Promise<{ sent: number; failed: number; waiting: number } | { error: string }> {
  const supabase = createSecretClient();
  if (!supabase) return { error: "SUPABASE_SECRET_KEY isn't set." };
  const started = Date.now();

  // The weekly update becomes a queued email when its time comes.
  await runWeekly().catch(() => "idle");

  // Rows left half-done by an interrupted run go back in the queue.
  await supabase
    .from("email_recipients")
    .update({ status: "pending", claimed_at: null })
    .eq("status", "sending")
    .lt("claimed_at", new Date(Date.now() - STALE_MS).toISOString());

  // Emails whose time has come start sending: everyone confirmed right now is added to the queue.
  const { data: due } = await supabase
    .from("emails")
    .select("id")
    .eq("status", "scheduled")
    .lte("scheduled_at", new Date().toISOString());
  for (const { id } of due ?? []) {
    // Only one run gets to start an email (the update only matches while it's still "scheduled").
    const { data: claimed } = await supabase.from("emails").update({ status: "sending" }).eq("id", id).eq("status", "scheduled").select("id");
    if (!claimed?.length) continue;
    const { data: subscribers } = await supabase.from("subscribers").select("id, email, first_name").eq("status", "confirmed");
    const rows = (subscribers ?? []).map((s) => ({ email_id: id, subscriber_id: s.id, to_email: s.email, first_name: s.first_name }));
    if (rows.length) await supabase.from("email_recipients").upsert(rows, { onConflict: "email_id,to_email", ignoreDuplicates: true });
  }

  const settings = await loadEmailSettings(supabase);
  let allowance = await remainingAllowance(supabase);
  const totals = { sent: 0, failed: 0, waiting: 0 };

  const { data: sending } = await supabase
    .from("emails")
    .select("id, subject, preheader, blocks")
    .eq("status", "sending")
    .order("scheduled_at", { ascending: true });
  for (const email of (sending ?? []) as EmailRow[]) {
    if (allowance > 0 && Date.now() - started < TIME_BUDGET_MS) {
      const result = await sendPending(supabase, email, settings, allowance, started);
      allowance -= result.sent;
      totals.sent += result.sent;
      totals.failed += result.failed;
    }
    const { count } = await supabase
      .from("email_recipients")
      .select("id", { count: "exact", head: true })
      .eq("email_id", email.id)
      .in("status", ["pending", "sending"]);
    totals.waiting += count ?? 0;
    if (!count) await supabase.from("emails").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", email.id);
  }
  return totals;
}

async function sendPending(
  supabase: SupabaseClient,
  email: EmailRow,
  settings: EmailSettings,
  allowance: number,
  started: number,
): Promise<{ sent: number; failed: number }> {
  const blocks = cleanBlocks(email.blocks);
  const base = siteUrl();
  let sent = 0;
  let failed = 0;

  while (allowance - sent > 0 && Date.now() - started < TIME_BUDGET_MS) {
    const { data: pending } = await supabase
      .from("email_recipients")
      .select("id")
      .eq("email_id", email.id)
      .eq("status", "pending")
      .limit(Math.min(BATCH_SIZE, allowance - sent));
    if (!pending?.length) break;

    // Claim these rows (the update only matches rows nobody else has claimed meanwhile).
    const { data: claimed } = await supabase
      .from("email_recipients")
      .update({ status: "sending", claimed_at: new Date().toISOString() })
      .in("id", pending.map((r) => r.id))
      .eq("status", "pending")
      .select("id, subscriber_id, to_email, first_name, attempts");
    const rows = (claimed ?? []) as RecipientRow[];
    if (!rows.length) continue;

    // People who unsubscribed (or were removed) since the email was queued don't get it.
    const { data: subs } = await supabase
      .from("subscribers")
      .select("id, token, status")
      .in("id", rows.flatMap((r) => r.subscriber_id ?? []));
    const subById = new Map((subs ?? []).map((s) => [s.id as string, s as { id: string; token: string; status: string }]));
    const skipped = rows.filter((r) => subById.get(r.subscriber_id ?? "")?.status !== "confirmed");
    const toSend = rows.filter((r) => !skipped.includes(r));
    if (skipped.length) {
      await supabase.from("email_recipients").update({ status: "skipped", claimed_at: null }).in("id", skipped.map((r) => r.id));
    }
    if (!toSend.length) continue;

    const messages: Email[] = toSend.map((r) => {
      const links = unsubscribeLinks(subById.get(r.subscriber_id!)!.token);
      const rendered = renderEmail({
        subject: email.subject,
        preheader: email.preheader,
        blocks,
        footer: settings.footer,
        fallbackName: settings.fallbackName,
        siteUrl: base,
        to: { firstName: r.first_name, unsubscribeUrl: links.pageUrl },
      });
      return { to: r.to_email, subject: rendered.subject, html: rendered.html, text: rendered.text, headers: links.headers };
    });

    const mark = (ids: string[], fields: Record<string, unknown>) => supabase.from("email_recipients").update({ claimed_at: null, ...fields }).in("id", ids);
    const markSent = (ids: string[]) => mark(ids, { status: "sent", sent_at: new Date().toISOString(), error: null });

    const batch = await sendEmailBatch(messages);
    if (!batch.error) {
      await markSent(toSend.map((r) => r.id));
      sent += toSend.length;
      continue;
    }
    if (batch.transient || batch.error.includes("RESEND_API_KEY")) {
      // Resend is busy or down: leave them waiting for the next run.
      await mark(toSend.map((r) => r.id), { status: "pending", error: batch.error });
      break;
    }

    // One bad address spoils a whole batch, so find out which by sending one by one.
    let stop = false;
    for (const [i, row] of toSend.entries()) {
      if (stop) {
        await mark([row.id], { status: "pending" });
        continue;
      }
      const result = await sendEmail(messages[i]);
      if (!result.error) {
        await markSent([row.id]);
        sent++;
      } else if (result.transient) {
        await mark([row.id], { status: "pending", error: result.error });
        stop = true;
      } else {
        await mark([row.id], { status: "failed", error: result.error, attempts: row.attempts + 1 });
        failed++;
      }
      await new Promise((resolve) => setTimeout(resolve, 600)); // Resend allows about 2 requests a second.
    }
    if (stop) break;
  }
  return { sent, failed };
}
