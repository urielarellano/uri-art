import Link from "next/link";
import type { AdminArtTile } from "@/lib/admin-art";
import { mediaUrl } from "@/lib/supabase/env";

/** One piece in the admin art grid. */
export function ArtTile({ art }: { art: AdminArtTile }) {
  const series = art.series;
  return (
    <Link href={`/admin/art/${art.id}`} className="group block">
      <div className="relative aspect-square overflow-hidden rounded bg-neutral-100">
        {art.thumb_path && <img src={mediaUrl(art.thumb_path)} alt="" loading="lazy" className="h-full w-full object-cover" />}
        {!art.published && <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 py-0.5 text-xs">Draft</span>}
      </div>
      <p className="mt-1.5 truncate text-sm group-hover:underline">{art.title || "Untitled"}</p>
      {/* "Finished · The story + 2 more": a long series name gets "…", the count stays. */}
      <p className="flex min-w-0 whitespace-nowrap text-xs text-neutral-500">
        <span className="shrink-0">{art.category === "sketch" ? "Sketch" : "Finished"}</span>
        {series.length > 0 && (
          <>
            <span className="shrink-0">&nbsp;·&nbsp;</span>
            <span className="min-w-0 truncate">{series[0]}</span>
            {series.length > 1 && <span className="shrink-0">&nbsp;+ {series.length - 1} more</span>}
          </>
        )}
      </p>
    </Link>
  );
}
