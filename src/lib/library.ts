/** A piece of art or a post, as shown in the admin's picker window. */
export type LibraryItem = {
  kind: "art" | "post";
  id: string;
  title: string;
  thumb_path: string | null;
  published: boolean;
  /** Null for posts. */
  category: "finished" | "sketch" | null;
  /** Name of the series it's in. */
  series: string | null;
  /** Art: date made, or uploaded if that's not set. Posts: date published, or started. */
  date: string;
};

type Row = {
  id: string;
  title: string;
  thumb_path: string | null;
  published: boolean;
  created_at: string;
  category?: string;
  made_on?: string | null;
  published_at?: string | null;
  /** One row at most, but the database client types it as a list. */
  series: unknown;
};

export function toLibraryItem(kind: LibraryItem["kind"], row: Row): LibraryItem {
  const series = (Array.isArray(row.series) ? row.series[0] : row.series) as { title: string } | null | undefined;
  return {
    kind,
    id: row.id,
    title: row.title,
    thumb_path: row.thumb_path,
    published: row.published,
    category: kind === "post" ? null : row.category === "sketch" ? "sketch" : "finished",
    series: series?.title ?? null,
    date: row.made_on ?? row.published_at ?? row.created_at,
  };
}

export type LibraryFilter = {
  search: string;
  type: "all" | "art" | "finished" | "sketch" | "post";
  /** "" for any, "none" for not in a series, otherwise "in:" plus the name. */
  series: string;
  /** "" for any, otherwise e.g. "2026-12". */
  month: string;
};

export const NO_FILTER: LibraryFilter = { search: "", type: "all", series: "", month: "" };

export const monthOf = (item: LibraryItem) => item.date.slice(0, 7);

export function filterLibrary<T extends LibraryItem>(items: T[], { search, type, series, month }: LibraryFilter): T[] {
  const query = search.trim().toLowerCase();
  return items.filter(
    (item) =>
      (item.title || "Untitled").toLowerCase().includes(query) &&
      (type === "all" || item.kind === type || item.category === type) &&
      (!series || (series === "none" ? !item.series : series === `in:${item.series}`)) &&
      (!month || monthOf(item) === month),
  );
}
