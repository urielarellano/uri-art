import { Suspense } from "react";
import Link from "next/link";
import { NewSeriesForm } from "@/components/admin/new-series-form";
import { requireAdmin } from "@/lib/auth";
import { inSeriesOrder } from "@/lib/series";
import { mediaUrl } from "@/lib/supabase/env";

export default function AdminSeriesPage() {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/art" className="text-sm text-neutral-500 hover:text-neutral-900">← All art</Link>
      <h1 className="text-xl">Series</h1>
      <NewSeriesForm />
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <SeriesList />
      </Suspense>
    </div>
  );
}

async function SeriesList() {
  const { supabase } = await requireAdmin();
  const itemFields = "thumb_path, published, created_at";
  const { data: series, error } = await supabase
    .from("series")
    .select(`id, title, published, cover_path, is_story, series_items(position, pinned, artworks(${itemFields}), posts(${itemFields}))`)
    .order("title");
  if (error) return <p className="text-sm text-red-700">Couldn&apos;t load series: {error.message}</p>;
  if (!series?.length) return <p className="text-sm text-neutral-500">No series yet.</p>;

  return (
    <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
      {series.map((s) => {
        const items = inSeriesOrder(
          s.series_items.flatMap((m) => {
            const item = (m.artworks ?? m.posts) as unknown as { thumb_path: string | null; published: boolean; created_at: string } | null;
            return item ? [{ ...item, series_position: m.position, series_pinned: m.pinned }] : [];
          }),
          s.is_story,
        );
        const count = items.length;
        // Same picture visitors see: the chosen one, or the first published item's.
        const cover = s.cover_path ?? items.find((i) => i.published && i.thumb_path)?.thumb_path;
        return (
          <li key={s.id}>
            <Link href={`/admin/series/${s.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-neutral-50">
              <span className="flex min-w-0 items-center gap-4">
                <span className="h-14 w-14 shrink-0 overflow-hidden rounded bg-neutral-100">
                  {cover && <img src={mediaUrl(cover)} alt="" loading="lazy" className="h-full w-full object-cover" />}
                </span>
                <span className="min-w-0 break-words">{s.title}</span>
              </span>
              <span className="shrink-0 text-xs text-neutral-500">
                {s.is_story ? "Story" : "Collection"} · {count} item{count === 1 ? "" : "s"} · {s.published ? "Published" : "Hidden"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
