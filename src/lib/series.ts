/** Order of items in a series. Shared by the public pages and the admin. */
export type SeriesOrderFields = {
  series_pinned: boolean;
  series_position: number | null;
  created_at: string;
};

/** Pinned first, then by position. Items without one (just added) lead, newest first. */
export function inSeriesOrder<T extends SeriesOrderFields>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      Number(b.series_pinned) - Number(a.series_pinned) ||
      (a.series_position ?? 0) - (b.series_position ?? 0) ||
      b.created_at.localeCompare(a.created_at),
  );
}
