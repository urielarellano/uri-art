import Link from "next/link";
import { Chevron } from "@/components/chevron";
import { entryHref, type SeriesEntry, type SeriesPlace } from "@/lib/art";

/** "Part of Wumpy", or "Part 2 of 5 · Wumpy" in a story. */
export function SeriesLine({ place: { series, index } }: { place: SeriesPlace }) {
  return (
    <>
      {series.isStory ? `Part ${index + 1} of ${series.entries.length} · ` : "Part of "}
      <Link href={`/art/series/${series.slug}`} className="underline underline-offset-2">{series.title}</Link>
    </>
  );
}

/** Previous/Next through the art and writing of a series, at the bottom of an item's page. */
export function SeriesSteps({ place: { series, index } }: { place: SeriesPlace }) {
  return (
    <nav
      aria-label={series.title}
      className="mx-auto mt-16 grid max-w-2xl grid-cols-3 items-center gap-4 border-t border-neutral-200 pt-6 text-sm"
    >
      <Step entry={series.entries[index - 1]} direction="left" />
      <div className="min-w-0 text-center text-neutral-500">
        {series.isStory && <p>Part {index + 1} of {series.entries.length}</p>}
        <Link href={`/art/series/${series.slug}`} className="line-clamp-2 break-words hover:text-neutral-900">
          {series.title}
        </Link>
      </div>
      <Step entry={series.entries[index + 1]} direction="right" />
    </nav>
  );
}

function Step({ entry, direction }: { entry: SeriesEntry | undefined; direction: "left" | "right" }) {
  if (!entry) return <span />;
  const back = direction === "left";
  return (
    <Link
      href={entryHref(entry)}
      className={`group flex min-w-0 items-center gap-2 ${back ? "" : "flex-row-reverse text-right"}`}
    >
      <Chevron direction={direction} />
      <span className="min-w-0">
        <span className="block group-hover:underline">{back ? "Previous" : "Next"}</span>
        <span className="block truncate text-neutral-500">{entry.title || "Untitled"}</span>
      </span>
    </Link>
  );
}
