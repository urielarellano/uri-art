"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { loadArtPage } from "@/app/(site)/art/actions";
import { pageHref } from "@/components/pagination";
import type { ArtItem, Category } from "@/lib/art";
import { ArtGrid } from "./art-grid";

type Props = {
  category: Category;
  basePath: string;
  /** The page the URL asked for, and its pieces. */
  page: number;
  items: ArtItem[];
  totalPages: number;
  total: number;
};

/**
 * A category's grid with a "Load more" button that adds the next page's pieces
 * to the same grid. The button is also a plain link to the next page, which
 * works without JavaScript and lets search engines find every piece.
 */
export function ArtGridWithMore({ category, basePath, page, items: firstItems, totalPages, total }: Props) {
  const [items, setItems] = useState(firstItems);
  const [loadedPage, setLoadedPage] = useState(page);
  const [loading, startLoading] = useTransition();
  const [failed, setFailed] = useState(false);

  const loadMore = () =>
    startLoading(async () => {
      setFailed(false);
      try {
        const next = await loadArtPage(category, loadedPage + 1);
        // New uploads shift pages along, so skip anything already shown.
        setItems((shown) => {
          const ids = new Set(shown.map((i) => i.id));
          return [...shown, ...next.filter((i) => !ids.has(i.id))];
        });
        setLoadedPage(loadedPage + 1);
      } catch {
        setFailed(true);
      }
    });

  return (
    <>
      <ArtGrid items={items} />
      {loadedPage < totalPages && (
        <div className="mt-16 flex flex-col items-center gap-3 text-sm">
          <Link
            href={pageHref(basePath, loadedPage + 1)}
            scroll={false}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              if (!loading) loadMore();
            }}
            aria-disabled={loading}
            className="btn-secondary px-5 py-2"
          >
            {loading ? "Loading…" : "Load more"}
          </Link>
          {page === 1 && (
            <span className="text-neutral-500">
              {items.length} of {total}
            </span>
          )}
          {failed && <span className="text-red-700">Couldn&apos;t load more. Try again.</span>}
        </div>
      )}
    </>
  );
}
