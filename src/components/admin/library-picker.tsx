"use client";

import { useEffect, useRef, useState } from "react";
import { filterLibrary, monthOf, NO_FILTER, type LibraryFilter, type PickItem } from "@/lib/library";
import { mediaUrl } from "@/lib/supabase/env";

type Props<T extends PickItem> = {
  title: string;
  items: T[];
  /** Pick just one; clicking it picks it right away. */
  single?: boolean;
  /** Text on the button, e.g. "Add to series". */
  action?: string;
  /** A remark about what's picked, e.g. that it will move. */
  note?: (picked: T[]) => string | false;
  /** Re-read the list when coming back to this tab, and link to the upload page. */
  refresh?: () => Promise<void>;
  /** Filter by "month" (default) or just "year". */
  dateFilter?: "month" | "year";
  /** There are more pieces on the server than `items` holds: shows a "Load more" button. */
  hasMore?: boolean;
  onLoadMore?: () => Promise<void>;
  onPick: (picked: T[]) => void;
  onClose: () => void;
};

/** Window to pick art and posts, with search and filters. Keeps the order they're clicked in. */
export function LibraryPicker<T extends PickItem>(props: Props<T>) {
  const { title, items, single, action = "Add", note, refresh, hasMore, onLoadMore, dateFilter = "month", onPick, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<LibraryFilter>(NO_FILTER);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!refresh) return;
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const set = (change: Partial<LibraryFilter>) => setFilter({ ...filter, ...change });
  const shown = filterLibrary(items, filter);
  const picked = pickedIds.flatMap((id) => items.find((i) => i.id === id) ?? []);
  const remark = note?.(picked);

  // Only offer filters that can match something.
  const hasPosts = items.some((i) => i.kind === "post");
  const hasArt = items.some((i) => i.kind === "art");
  const hasSeries = items.some((i) => i.kind === "series");
  const seriesNames = [...new Set(items.flatMap((i) => i.series))].sort((a, b) => a.localeCompare(b));
  const months = [...new Set(items.map((item) => monthOf(item).slice(0, dateFilter === "year" ? 4 : 7)))].sort().reverse();

  const click = (item: T) => {
    if (single) return onPick([item]);
    setPickedIds(pickedIds.includes(item.id) ? pickedIds.filter((id) => id !== item.id) : [...pickedIds, item.id]);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={() => !dialogRef.current?.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={title}
      // The site's own colors and an outline, so it stands out from the page in dark mode too.
      className="m-auto w-[min(48rem,calc(100vw-2rem))] rounded border border-neutral-300 bg-white p-0 text-neutral-900 shadow-xl backdrop:bg-black/50"
    >
      <div className="flex h-[85dvh] flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg">{title}</h2>
          {refresh && (
            <a href="/admin/art/new" target="_blank" rel="noopener" className="text-sm underline">
              Upload new art (new tab)
            </a>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input
            type="search"
            value={filter.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Search by title"
            aria-label="Search by title"
            className="field min-w-0"
          />
          <select
            value={filter.type}
            onChange={(e) => set({ type: e.target.value as LibraryFilter["type"] })}
            aria-label="Type"
            className="field min-w-0"
          >
            <option value="all">{hasSeries ? "Everything" : hasPosts ? "Art and writing" : "All art"}</option>
            {hasArt && (hasPosts || hasSeries) && <option value="art">All art</option>}
            {hasArt && <option value="finished">Finished pieces</option>}
            {hasArt && <option value="sketch">Sketches</option>}
            {hasPosts && <option value="post">Writing</option>}
            {hasSeries && <option value="series">Series</option>}
          </select>
          <select
            value={filter.series}
            onChange={(e) => set({ series: e.target.value })}
            aria-label="Series"
            className="field min-w-0"
          >
            <option value="">Any series</option>
            <option value="none">Not in a series</option>
            {seriesNames.map((name) => (
              <option key={name} value={`in:${name}`}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={filter.month}
            onChange={(e) => set({ month: e.target.value })}
            aria-label={dateFilter === "year" ? "Year" : "Month"}
            className="field min-w-0"
          >
            <option value="">{dateFilter === "year" ? "Any year" : "Any date"}</option>
            {months.map((month) => (
              <option key={month} value={month}>
                {dateFilter === "year" ? month : monthName(month)}
              </option>
            ))}
          </select>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.length ? (
            <ul className="grid grid-cols-3 gap-3 p-1 sm:grid-cols-5">
              {shown.map((item) => (
                <li key={item.id}>
                  <Tile item={item} order={pickedIds.indexOf(item.id) + 1} onClick={() => click(item)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral-500">{items.length ? "No matches." : "Nothing to pick from yet."}</p>
          )}
          {hasMore && onLoadMore && (
            <div className="flex flex-col items-start gap-1 p-1 pt-4">
              <button
                type="button"
                disabled={loadingMore}
                onClick={async () => {
                  setLoadingMore(true);
                  setLoadError(false);
                  try {
                    await onLoadMore();
                  } catch {
                    setLoadError(true);
                  } finally {
                    setLoadingMore(false);
                  }
                }}
                className="btn-secondary"
              >
                {loadingMore ? "Loading…" : "Load more"}
              </button>
              <p className="text-xs text-neutral-500">
                {filter.search || filter.type !== "all" || filter.series || filter.month
                  ? "Search and filters only look through what's loaded so far."
                  : "Older art isn't loaded yet."}
              </p>
              {loadError && <p className="text-xs text-red-700">Couldn&apos;t load more. Try again.</p>}
            </div>
          )}
        </div>

        {remark && <p className="text-sm text-amber-700">{remark}</p>}
        <div className="flex gap-3">
          {!single && (
            <button type="button" disabled={!picked.length} onClick={() => onPick(picked)} className="btn">
              {action}
              {picked.length ? ` (${picked.length})` : ""}
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Tile({ item, order, onClick }: { item: PickItem; order: number; onClick: () => void }) {
  const title = item.title || "Untitled";
  const type = item.kind === "post" ? "Writing" : item.kind === "series" ? "Series" : item.category === "sketch" ? "Sketch" : "Finished";
  return (
    <button type="button" aria-pressed={order > 0} onClick={onClick} className="w-full text-left">
      <span
        className={`relative block aspect-square overflow-hidden rounded bg-neutral-100 ${order ? "ring-2 ring-green-700" : ""}`}
      >
        {item.thumb_path ? (
          <img src={mediaUrl(item.thumb_path)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="block p-2 text-sm text-neutral-500">No picture</span>
        )}
        {order > 0 && (
          <span className="absolute right-1 top-1 min-w-6 rounded-full bg-green-700 px-1.5 text-center text-sm text-white">
            {order}
          </span>
        )}
      </span>
      <span className="mt-1 block truncate text-xs">{title}</span>
      <span className="block truncate text-xs text-neutral-500">
        {[type, !item.published && "Draft", ...item.series].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

/** "2026-12" → "December 2026" */
function monthName(month: string) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}
