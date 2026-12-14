import { Suspense } from "react";
import Link from "next/link";
import { Chevron } from "@/components/chevron";
import { ChooseSeries, SeriesChoice } from "@/components/from-series";
import { entryHref, type SeriesEntry, type SeriesPlace } from "@/lib/art";
import { mediaUrl } from "@/lib/supabase/env";

/**
 * The bottom of a page in one or more series: the card of the series it was
 * opened from (else the one it joined first), and "Also in" with the others.
 */
export function SeriesSection({ places, className }: { places: SeriesPlace[]; className: string }) {
  if (!places.length) return null;
  const series = places.map((p) => ({ slug: p.series.slug, title: p.series.title }));
  const cards = places.map((p) => <SeriesCard key={p.series.slug} place={p} />);
  return (
    <div className={className}>
      {/* Before the URL is known (first load of a prerendered page): the first series. */}
      <Suspense fallback={<SeriesChoice series={series} cards={cards} index={0} />}>
        <ChooseSeries series={series} cards={cards} />
      </Suspense>
    </div>
  );
}

/**
 * One series of an artwork or writing: the top opens the series, the bottom
 * goes to its previous or next item (as opened from this series).
 */
export function SeriesCard({ place: { series, index }, className = "" }: { place: SeriesPlace; className?: string }) {
  const previous = series.entries[index - 1];
  const next = series.entries[index + 1];
  return (
    <section aria-label={`Series: ${series.title}`} className={`mx-auto max-w-2xl border border-neutral-200 text-sm ${className}`}>
      <Link href={`/art/series/${series.slug}`} className="group flex items-center gap-4 p-3 hover:bg-neutral-50">
        {series.coverPath && (
          <img src={mediaUrl(series.coverPath)} alt="" loading="lazy" className="h-14 w-14 shrink-0 bg-neutral-100 object-cover" />
        )}
        <span className="min-w-0">
          <span className="block text-neutral-500">
            {series.isStory ? `Part ${index + 1} of ${series.entries.length} in the series` : "Part of the series"}
          </span>
          <span className="block truncate text-base group-hover:underline group-hover:underline-offset-4">{series.title}</span>
        </span>
        <span className="ml-auto shrink-0 pr-1 text-neutral-500 group-hover:text-neutral-900">
          View <span aria-hidden="true">→</span>
        </span>
      </Link>
      {(previous || next) && (
        <div className="grid grid-cols-2 gap-4 border-t border-neutral-200 p-3">
          <EntryStep entry={previous} seriesSlug={series.slug} direction="left" />
          <EntryStep entry={next} seriesSlug={series.slug} direction="right" />
        </div>
      )}
    </section>
  );
}

function EntryStep({ entry, seriesSlug, direction }: { entry: SeriesEntry | undefined; seriesSlug: string; direction: "left" | "right" }) {
  if (!entry) return <span />;
  return (
    <Step href={entryHref(entry, seriesSlug)} label={direction === "left" ? "Previous" : "Next"} title={entry.title} direction={direction} />
  );
}

/** One side of a Previous/Next (or Newer/Older) bar: the word, and the title it leads to. */
export function Step({ href, label, title, direction }: { href: string; label: string; title: string; direction: "left" | "right" }) {
  return (
    <Link
      href={href}
      className={`group flex min-w-0 items-center gap-2 ${direction === "left" ? "" : "flex-row-reverse text-right"}`}
    >
      <Chevron direction={direction} />
      <span className="min-w-0">
        <span className="block group-hover:underline">{label}</span>
        <span className="block truncate text-neutral-500">{title || "Untitled"}</span>
      </span>
    </Link>
  );
}

type Neighbor = { href: string; title: string } | null;

/** Newer/Older bar at the bottom of an art or writing page, each side with the title it leads to. */
export function NewerOlderBar({ newer, older, label, className }: { newer: Neighbor; older: Neighbor; label: string; className: string }) {
  if (!newer && !older) return null;
  return (
    <nav
      aria-label={label}
      className={`mx-auto grid max-w-2xl grid-cols-2 items-center gap-4 border-t border-neutral-200 pt-6 text-sm ${className}`}
    >
      {newer ? <Step href={newer.href} label="Newer" title={newer.title} direction="left" /> : <span />}
      {older ? <Step href={older.href} label="Older" title={older.title} direction="right" /> : <span />}
    </nav>
  );
}
