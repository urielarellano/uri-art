import Link from "next/link";
import type { SeriesSummary } from "@/lib/art";
import { seriesSize } from "@/lib/series";
import { mediaUrl } from "@/lib/supabase/env";

export function SeriesCards({ series }: { series: SeriesSummary[] }) {
  if (!series.length) return <p className="text-neutral-500">No series yet.</p>;
  return (
    <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
      {series.map((s) => (
        <li key={s.id}>
          <Link href={`/art/series/${s.slug}`} className="group block">
            <div className="aspect-[4/5] overflow-hidden bg-neutral-100">
              {s.coverPath && (
                <img
                  src={mediaUrl(s.coverPath)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-opacity group-hover:opacity-85"
                />
              )}
            </div>
            <p className="mt-2 group-hover:underline group-hover:underline-offset-4">{s.title}</p>
            <p className="text-sm text-neutral-500">
              {s.isStory ? "Story" : "Collection"} · {seriesSize(s.isStory, s.count)}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
