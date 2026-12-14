"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { inSeriesOrder, type SeriesOrderFields } from "@/lib/series";
import { mediaUrl } from "@/lib/supabase/env";
import { removeFromSeries, saveSeriesOrder, setSeriesPinned } from "../actions";

export type SeriesItem = SeriesOrderFields & {
  kind: "art" | "post";
  id: string;
  title: string;
  thumb_path: string | null;
  published: boolean;
};

/** The pieces and posts in a series: reorder (drag or arrows), pin, remove. Saves right away. */
export function SeriesItems({ seriesId, isStory, items: saved }: { seriesId: string; isStory: boolean; items: SeriesItem[] }) {
  const [items, setItems] = useOptimistic(saved);
  const [, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropOn, setDropOn] = useState<number | null>(null);

  /** Show the change at once, then save it. If saving fails, it snaps back. */
  const apply = (next: SeriesItem[], save: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError("");
      setItems(next);
      const result = await save().catch(() => ({ error: "Couldn't save. Check your connection and try again." }));
      if (result.error) setError(result.error);
    });

  /** Pinned items stay above the rest, so moves only happen within each group. */
  const canMove = (from: number, to: number) =>
    from !== to && items[to] !== undefined && items[from]?.series_pinned === items[to].series_pinned;

  const move = (from: number, to: number) => {
    if (!canMove(from, to)) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    const numbered = next.map((item, i) => ({ ...item, series_position: i + 1 }));
    apply(numbered, () => saveSeriesOrder(seriesId, numbered.map((i) => i.id)));
  };

  if (!items.length) return <p className="text-sm text-neutral-500">Nothing in this series yet.</p>;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-neutral-500">
        Drag or use the arrows to reorder. Pinned items come first. Changes save right away.
      </p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
        {items.map((item, i) => {
          const title = item.title || "Untitled";
          const ref = { kind: item.kind, id: item.id };
          return (
            <li
              key={item.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", title); // Firefox needs some data to start a drag
                setDragging(i);
              }}
              onDragOver={(e) => {
                if (dragging === null || !canMove(dragging, i)) return setDropOn(null);
                e.preventDefault();
                setDropOn(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging !== null) move(dragging, i);
              }}
              onDragEnd={() => {
                setDragging(null);
                setDropOn(null);
              }}
              className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-2 sm:cursor-grab ${dragging === i ? "opacity-40" : ""} ${dropOn === i ? "bg-neutral-100" : ""}`}
            >
              <Link
                href={item.kind === "art" ? `/admin/art/${item.id}` : `/admin/posts/${item.id}`}
                draggable={false}
                className="group flex min-w-0 flex-1 basis-48 items-center gap-3"
              >
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded bg-neutral-100">
                  {item.thumb_path && (
                    <img src={mediaUrl(item.thumb_path)} alt="" draggable={false} className="h-full w-full object-cover" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate group-hover:underline">{title}</span>
                  <span className="block text-xs text-neutral-500">
                    {[item.kind === "art" ? "Art" : "Post", !item.published && "Draft", item.series_pinned && "Pinned"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </Link>
              <div className="flex items-center gap-3 text-sm">
                <button
                  type="button"
                  aria-label={`Move ${title} up`}
                  disabled={!canMove(i, i - 1)}
                  onClick={() => move(i, i - 1)}
                  className="btn-secondary disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${title} down`}
                  disabled={!canMove(i, i + 1)}
                  onClick={() => move(i, i + 1)}
                  className="btn-secondary disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`${item.series_pinned ? "Unpin" : "Pin"} ${title}`}
                  onClick={() => {
                    const pinned = !item.series_pinned;
                    const next = items.map((it) => (it.id === item.id ? { ...it, series_pinned: pinned } : it));
                    apply(inSeriesOrder(next, isStory), () => setSeriesPinned(seriesId, ref, pinned));
                  }}
                  className="btn-secondary w-16"
                >
                  {item.series_pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${title} from this series`}
                  title="Remove from this series (it isn't deleted)"
                  onClick={() => apply(items.filter((it) => it.id !== item.id), () => removeFromSeries(seriesId, ref))}
                  className="text-neutral-500 hover:text-red-700"
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
