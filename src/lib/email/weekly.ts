import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSecretClient } from "@/lib/supabase/secret";
import { DEFAULT_TIMEZONE, weeklySlot } from "@/lib/timezone";
import { cleanBlocks, isEmptyEmail, newBlockId, resolveWeeklyBlocks, shorten, type EmailBlock, type WeeklyItem } from "./blocks";

/**
 * The weekly update. There is always one draft email (kind "weekly") waiting
 * for the next send time: its blocks are mine to edit, and a "weekly" block in
 * it stands for everything published since the last update.
 *
 * Every 5 minutes (from processEmailQueue) runWeekly() checks whether a send
 * time has come, and then:
 * - "hold this week" was pressed: nothing goes out, and what was published rolls into the next one;
 * - nothing was published and nothing was added by hand: nothing goes out (and the same rolls on);
 * - otherwise the weekly block is replaced by the real cards and the draft is queued like any email.
 */

export type WeeklySettings = {
  on: boolean;
  /** 0 = Sunday ... 6 = Saturday. */
  day: number;
  hour: number;
  subject: string;
  timezone: string;
  /** Everything published up to here has been announced already. */
  anchor: string | null;
  /** The latest send time dealt with. */
  lastSlot: string | null;
};

const OFF: WeeklySettings = { on: false, day: 2, hour: 10, subject: "New this week", timezone: DEFAULT_TIMEZONE, anchor: null, lastSlot: null };

/** Reads the weekly settings (all off until the SQL has been run). */
export async function loadWeeklySettings(supabase: SupabaseClient): Promise<WeeklySettings> {
  const { data } = await supabase
    .from("site_settings")
    .select("email_timezone, weekly_on, weekly_day, weekly_hour, weekly_subject, weekly_anchor, weekly_last_slot")
    .eq("id", 1)
    .maybeSingle();
  if (!data) return OFF;
  return {
    on: data.weekly_on,
    day: data.weekly_day,
    hour: data.weekly_hour,
    subject: data.weekly_subject,
    timezone: data.email_timezone,
    anchor: data.weekly_anchor,
    lastSlot: data.weekly_last_slot,
  };
}

/** The send time that most recently came, and the one coming next. */
export const latestSlot = (s: WeeklySettings, now = Date.now()) => weeklySlot(now, s.timezone, s.day, s.hour, "before");
export const nextSlot = (s: WeeklySettings, now = Date.now()) => weeklySlot(now, s.timezone, s.day, s.hour, "after");

type ArtRow = { id: string; title: string; slug: string; description: string | null; thumb_path: string | null; published_at: string };
type PostRow = { id: string; title: string; slug: string; excerpt: string | null; thumb_path: string | null; published_at: string };

/**
 * What was published after `from` and up to `to`: art (published_at is set the
 * first time a piece is published) and writing (its date, which for scheduled
 * posts is the time they went live). Newest first.
 */
export async function weeklyItems(supabase: SupabaseClient, from: string | null, to: string): Promise<WeeklyItem[]> {
  const window = <T extends { gt: (c: string, v: string) => T; lte: (c: string, v: string) => T }>(query: T) => {
    const bounded = query.lte("published_at", to);
    return from ? bounded.gt("published_at", from) : bounded;
  };
  const [art, posts] = await Promise.all([
    window(
      supabase.from("artworks").select("id, title, slug, description, thumb_path, published_at").eq("published", true),
    ).order("published_at", { ascending: false }),
    window(supabase.from("posts").select("id, title, slug, excerpt, thumb_path, published_at").eq("published", true)).order("published_at", {
      ascending: false,
    }),
  ]);
  return [
    ...((art.data ?? []) as ArtRow[]).map<WeeklyItem>((a) => ({
      key: `art:${a.id}`,
      kind: "art",
      slug: a.slug,
      title: a.title,
      summary: shorten(a.description ?? ""),
      thumbPath: a.thumb_path,
      publishedAt: a.published_at,
    })),
    ...((posts.data ?? []) as PostRow[]).map<WeeklyItem>((p) => ({
      key: `post:${p.id}`,
      kind: "post",
      slug: p.slug,
      title: p.title,
      summary: shorten(p.excerpt ?? ""),
      thumbPath: p.thumb_path,
      publishedAt: p.published_at,
    })),
  ];
}

type WeeklyDraftRow = { id: string; subject: string; blocks: unknown; weekly_held: boolean };

/** The weekly draft waiting for its send time, if there is one (a query to run alongside others, then pass to ensureUpcomingWeekly). */
export async function findWeeklyDraft(supabase: SupabaseClient): Promise<WeeklyDraftRow | null> {
  const { data } = await supabase
    .from("emails")
    .select("id, subject, blocks, weekly_held")
    .eq("kind", "weekly")
    .eq("status", "draft")
    .limit(1)
    .maybeSingle();
  return data;
}

/**
 * The draft waiting for the next send time; made if there isn't one (and the weekly update is on).
 * Pass `found` when the draft was already looked up, to save a round trip.
 */
export async function ensureUpcomingWeekly(
  supabase: SupabaseClient,
  settings: WeeklySettings,
  found?: WeeklyDraftRow | null,
): Promise<{ id: string; subject: string; blocks: EmailBlock[]; held: boolean } | null> {
  if (!settings.on) return null;
  let data: WeeklyDraftRow | null = found === undefined ? await findWeeklyDraft(supabase) : found;
  if (!data) {
    const created = await supabase
      .from("emails")
      .insert({ kind: "weekly", subject: settings.subject, blocks: [{ id: newBlockId(), type: "weekly", excluded: [] }] })
      .select("id, subject, blocks, weekly_held")
      .single();
    data = created.data;
  }
  return data ? { id: data.id, subject: data.subject, blocks: cleanBlocks(data.blocks), held: data.weekly_held } : null;
}

/** A send time more than this late is skipped (the site or the timer was down), and its items roll into the next update. */
const MAX_LATE_MS = 24 * 3600_000;

/** Called every 5 minutes. Does nothing unless a send time has come that hasn't been dealt with. */
export async function runWeekly(): Promise<"sent" | "held" | "empty" | "missed" | "idle"> {
  const supabase = createSecretClient();
  if (!supabase) return "idle";
  const settings = await loadWeeklySettings(supabase);
  if (!settings.on) return "idle";

  const now = Date.now();
  const slot = latestSlot(settings, now);
  if (settings.lastSlot && slot.getTime() <= new Date(settings.lastSlot).getTime()) return "idle";

  // Only one run gets to deal with a send time.
  const { data: claimed } = await supabase
    .from("site_settings")
    .update({ weekly_last_slot: slot.toISOString() })
    .eq("id", 1)
    .or(`weekly_last_slot.is.null,weekly_last_slot.lt.${slot.toISOString()}`)
    .select("id");
  if (!claimed?.length) return "idle";
  if (now - slot.getTime() > MAX_LATE_MS) return "missed";

  const draft = await ensureUpcomingWeekly(supabase, settings);
  if (!draft) return "idle";
  if (draft.held) {
    await supabase.from("emails").update({ weekly_held: false }).eq("id", draft.id);
    return "held";
  }

  const items = await weeklyItems(supabase, settings.anchor, slot.toISOString());
  const blocks = resolveWeeklyBlocks(draft.blocks, items);
  if (isEmptyEmail(blocks) || !draft.subject.trim()) return "empty";

  const { data: queued } = await supabase
    .from("emails")
    .update({ blocks, status: "scheduled", scheduled_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", draft.id)
    .eq("status", "draft")
    .select("id");
  if (!queued?.length) return "idle";
  await supabase.from("site_settings").update({ weekly_anchor: slot.toISOString() }).eq("id", 1);
  await ensureUpcomingWeekly(supabase, settings); // The draft for the week after.
  return "sent";
}
