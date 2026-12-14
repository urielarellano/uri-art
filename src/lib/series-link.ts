/**
 * An artwork or writing opened from one of its series gets `?series=<its slug>`
 * on its URL, so its page shows that series' card first, without Newer/Older.
 * Safe for client code.
 */
export const FROM_SERIES_KEY = "series";

const from = (seriesSlug: string) => `?${FROM_SERIES_KEY}=${encodeURIComponent(seriesSlug)}`;

export const postInSeriesHref = (slug: string, seriesSlug: string) => `/writing/${slug}${from(seriesSlug)}`;
export const artInSeriesHref = (slug: string, seriesSlug: string) => `/art/${slug}${from(seriesSlug)}`;

/** The series a page was opened from, if any. Older links said `?from=series`, without which one. */
export function seriesFromParams(params: URLSearchParams): string | null | undefined {
  if (params.has(FROM_SERIES_KEY)) return params.get(FROM_SERIES_KEY);
  return params.get("from") === "series" ? null : undefined;
}
