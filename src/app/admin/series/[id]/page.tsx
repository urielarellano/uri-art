import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ThumbnailField } from "@/components/admin/thumbnail-field";
import { requireAdmin } from "@/lib/auth";
import { LIBRARY_SERIES, toLibraryItem } from "@/lib/library";
import { inSeriesOrder } from "@/lib/series";
import { deleteSeries } from "../../art/actions";
import { removeSeriesCover, setSeriesCoverFrom, uploadSeriesCover } from "../actions";
import { AddToSeries } from "./add-to-series";
import { SeriesForm } from "./series-form";
import { SeriesItems } from "./series-items";

export default function EditSeriesPage({ params }: PageProps<"/admin/series/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      <SeriesEditor params={params} />
    </Suspense>
  );
}

async function SeriesEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  // All art and posts: the ones in this series are listed, the rest can be added.
  const fields = `id, title, thumb_path, published, created_at, ${LIBRARY_SERIES}`;
  const [{ data: series }, members, art, posts] = await Promise.all([
    supabase.from("series").select("id, title, slug, description, published, cover_path, is_story").eq("id", id).maybeSingle(),
    supabase.from("series_items").select("artwork_id, post_id, position, pinned").eq("series_id", id),
    supabase.from("artworks").select(`${fields}, category, made_on`).order("created_at", { ascending: false }),
    supabase.from("posts").select(`${fields}, published_at`).order("created_at", { ascending: false }),
  ]);
  if (!series) notFound();
  const loadError = members.error ?? art.error ?? posts.error;
  if (loadError) return <p className="text-sm text-red-700">Couldn&apos;t load this series: {loadError.message}</p>;

  const all = [
    ...(art.data ?? []).map((a) => ({ ...a, kind: "art" as const })),
    ...(posts.data ?? []).map((p) => ({ ...p, kind: "post" as const })),
  ];
  // Its place and pin in this series.
  const place = new Map((members.data ?? []).map((m) => [m.artwork_id ?? m.post_id, m]));
  const items = inSeriesOrder(
    all.flatMap((i) => {
      const m = place.get(i.id);
      return m ? [{ ...i, series_position: m.position, series_pinned: m.pinned }] : [];
    }),
    series.is_story,
  );
  const options = all.filter((i) => !place.has(i.id)).map((i) => toLibraryItem(i.kind, i));
  // This series' own items first: the likeliest thumbnails.
  const withPicture = [...items.map((i) => toLibraryItem(i.kind, i)), ...options].filter((i) => i.thumb_path);

  return (
    <div className="flex flex-col gap-10">
      <div className="flex items-center justify-between gap-4 text-sm">
        <Link href="/admin/series" className="text-neutral-500 hover:text-neutral-900">← All series</Link>
        <div className="flex items-center gap-5">
          {series.published ? (
            <Link href={`/art/series/${series.slug}`} className="underline">View on site</Link>
          ) : (
            <span className="text-neutral-500">Hidden</span>
          )}
          <ConfirmDelete
            action={deleteSeries.bind(null, series.id)}
            label="Delete series"
            confirmText="Are you sure you want to delete this series? The art and posts in it are kept, and stay in any other series they're in."
          />
        </div>
      </div>

      <ThumbnailField
        help={
          series.cover_path
            ? "Remove it to go back to the first item's picture."
            : "Right now the first item's picture is used."
        }
        currentPath={series.cover_path}
        folder="series-covers"
        options={withPicture}
        upload={uploadSeriesCover.bind(null, series.id)}
        pick={setSeriesCoverFrom.bind(null, series.id)}
        remove={removeSeriesCover.bind(null, series.id)}
      />

      <SeriesForm series={series} />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg">In this series ({items.length})</h2>
        <AddToSeries seriesId={series.id} options={options} />
        <SeriesItems seriesId={series.id} isStory={series.is_story} items={items} />
      </section>
    </div>
  );
}
