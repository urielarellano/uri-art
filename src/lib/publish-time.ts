/**
 * A post's published_at when it's published: its date on the site, and, when
 * still in the future, the time it goes live (scheduled publishing).
 *
 * - `schedule` "now": live right away, dated now.
 * - `schedule` an ISO time: goes live then. Must be in the future, unless it's the time already set.
 * - no `schedule`: keeps the date it has (a published or scheduled post stays as it is;
 *   one published before and taken down keeps its first date), else now.
 */
export function choosePublishedAt(
  current: { published: boolean; published_at: string | null } | null,
  schedule?: string | null,
): { at: string; error?: undefined } | { error: string } {
  const now = Date.now();
  const existing = current?.published_at ? new Date(current.published_at).getTime() : null;
  if (schedule === "now") return { at: new Date(now).toISOString() };
  if (schedule) {
    const at = new Date(schedule).getTime();
    if (Number.isNaN(at)) return { error: "That date and time doesn't look right." };
    if (at <= now && at !== existing) return { error: "That time has already passed. Pick a time in the future." };
    return { at: new Date(at).toISOString() };
  }
  // A scheduled post that was unpublished, then published again without a time: now.
  if (existing !== null && (current?.published || existing <= now)) return { at: current!.published_at! };
  return { at: new Date(now).toISOString() };
}

/** True when a published post's time hasn't come yet. */
export const isScheduled = (post: { published: boolean; published_at: string | null }) =>
  post.published && !!post.published_at && new Date(post.published_at).getTime() > Date.now();
