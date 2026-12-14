/** Order of items in a series. Shared by the public pages and the admin. */
export type SeriesOrderFields = {
  series_pinned: boolean;
  series_position: number | null;
  created_at: string;
};

/**
 * Pinned first, then by position. Items without one (just added) lead a
 * collection, newest first, and end a story, oldest first.
 */
export function inSeriesOrder<T extends SeriesOrderFields>(items: T[], isStory: boolean): T[] {
  const unplaced = isStory ? Number.MAX_SAFE_INTEGER : 0;
  return [...items].sort(
    (a, b) =>
      Number(b.series_pinned) - Number(a.series_pinned) ||
      (a.series_position ?? unplaced) - (b.series_position ?? unplaced) ||
      (isStory ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at)),
  );
}

/** "5 parts" for a story, "12 pieces" for a collection. */
export function seriesSize(isStory: boolean, count: number): string {
  return `${count} ${isStory ? "part" : "piece"}${count === 1 ? "" : "s"}`;
}

/** The value of a series picker's "+ New series…" option. */
export const NEW_SERIES = "__new";
