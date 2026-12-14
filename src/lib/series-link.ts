/**
 * An artwork or writing opened from its series gets this on its URL, so its
 * page shows only the series card, without Newer/Older. Safe for client code.
 */
export const FROM_SERIES = { key: "from", value: "series" } as const;

const fromSeries = `?${FROM_SERIES.key}=${FROM_SERIES.value}`;

export const postInSeriesHref = (slug: string) => `/writing/${slug}${fromSeries}`;
export const artInSeriesHref = (slug: string) => `/art/${slug}${fromSeries}`;
