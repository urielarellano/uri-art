"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { seriesFromParams } from "@/lib/series-link";

/**
 * Shows its children unless the page was opened from one of its series
 * (?series=…). Used for the Newer/Older bar of art and writing, which only gets
 * in the way while going through a series. The children are rendered on the
 * server; only the choice is made here, so the page itself can stay prerendered.
 */
export function UnlessFromSeries({ children }: { children: ReactNode }) {
  return seriesFromParams(useSearchParams()) === undefined ? children : null;
}

type SeriesLink = { slug: string; title: string };

/**
 * The series card of a piece in one or more series: the one the page was opened
 * from, else the one it joined first. `cards` are rendered on the server, one per
 * series, in the same order as `series`.
 */
export function ChooseSeries({ series, cards }: { series: SeriesLink[]; cards: ReactNode[] }) {
  const from = seriesFromParams(useSearchParams());
  const index = Math.max(0, series.findIndex((s) => s.slug === from));
  return <SeriesChoice series={series} cards={cards} index={index} />;
}

/** At most this many names in "Also in" before "+ N more". */
const SHOWN = 3;

/** One series' card, then "Also in: …" with the others. */
export function SeriesChoice({ series, cards, index }: { series: SeriesLink[]; cards: ReactNode[]; index: number }) {
  const [all, setAll] = useState(false);
  const others = series.filter((_, i) => i !== index);
  // A name or two more doesn't need hiding.
  const shown = all || others.length <= SHOWN + 1 ? others : others.slice(0, SHOWN);
  return (
    <>
      {cards[index]}
      {others.length > 0 && (
        <p className="mx-auto mt-3 max-w-2xl text-sm text-neutral-500">
          Also in:{" "}
          {shown.map((s, i) => (
            <span key={s.slug}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <Link href={`/art/series/${s.slug}`} className="text-neutral-700 underline-offset-4 hover:text-neutral-900 hover:underline">
                {s.title}
              </Link>
            </span>
          ))}
          {shown.length < others.length && (
            <>
              {" "}
              <button type="button" onClick={() => setAll(true)} className="cursor-pointer hover:text-neutral-900">
                + {others.length - shown.length} more
              </button>
            </>
          )}
        </p>
      )}
    </>
  );
}
