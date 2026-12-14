import { Suspense } from "react";
import Link from "next/link";
import { NewSeriesForm } from "@/components/admin/new-series-form";
import { requireAdmin } from "@/lib/auth";
import { ITEM_SERIES, seriesOfAdmin } from "@/lib/series-admin";
import { mediaUrl } from "@/lib/supabase/env";

export default function AdminArtPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl">Art</h1>
        <div className="flex items-center gap-4">
          <Link href="/admin/series" className="text-sm underline">Manage series</Link>
          <Link href="/admin/art/new" className="btn">Upload</Link>
        </div>
      </div>
      <NewSeriesForm />
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <ArtGrid />
      </Suspense>
    </div>
  );
}

async function ArtGrid() {
  const { supabase } = await requireAdmin();
  const { data: art, error } = await supabase
    .from("artworks")
    .select(`id, title, category, published, thumb_path, ${ITEM_SERIES}`)
    .order("created_at", { ascending: false });

  if (error) return <p className="text-sm text-red-700">Couldn&apos;t load art: {error.message}</p>;
  if (!art?.length) return <p className="text-sm text-neutral-500">Nothing uploaded yet.</p>;

  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
      {art.map((a) => {
        const series = seriesOfAdmin(a.series_items);
        return (
          <li key={a.id}>
            <Link href={`/admin/art/${a.id}`} className="group block">
              <div className="relative aspect-square overflow-hidden rounded bg-neutral-100">
                {a.thumb_path && (
                  <img src={mediaUrl(a.thumb_path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
                {!a.published && (
                  <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 py-0.5 text-xs">Draft</span>
                )}
              </div>
              <p className="mt-1.5 truncate text-sm group-hover:underline">{a.title || "Untitled"}</p>
              {/* "Finished · The story + 2 more": a long series name gets "…", the count stays. */}
              <p className="flex min-w-0 whitespace-nowrap text-xs text-neutral-500">
                <span className="shrink-0">{a.category === "sketch" ? "Sketch" : "Finished"}</span>
                {series.length > 0 && (
                  <>
                    <span className="shrink-0">&nbsp;·&nbsp;</span>
                    <span className="min-w-0 truncate">{series[0].title}</span>
                    {series.length > 1 && <span className="shrink-0">&nbsp;+ {series.length - 1} more</span>}
                  </>
                )}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
