import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { requireAdmin } from "@/lib/auth";
import { inSeriesOrder } from "@/lib/series";
import { deleteSeries } from "../../art/actions";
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
  const fields = "id, title, thumb_path, published, created_at, series_id, series_position, series_pinned, series(title)";
  const [{ data: series }, art, posts] = await Promise.all([
    supabase.from("series").select("id, title, slug, description, published").eq("id", id).maybeSingle(),
    supabase.from("artworks").select(fields).order("created_at", { ascending: false }),
    supabase.from("posts").select(fields).order("created_at", { ascending: false }),
  ]);
  if (!series) notFound();
  const loadError = art.error ?? posts.error;
  if (loadError) return <p className="text-sm text-red-700">Couldn&apos;t load this series: {loadError.message}</p>;

  const all = [
    ...(art.data ?? []).map((a) => ({ ...a, kind: "art" as const })),
    ...(posts.data ?? []).map((p) => ({ ...p, kind: "post" as const })),
  ];
  const items = inSeriesOrder(all.filter((i) => i.series_id === id));
  const options = all
    .filter((i) => i.series_id !== id)
    .map(({ kind, id, title, thumb_path, published, series }) => {
      const current = (Array.isArray(series) ? series[0] : series) as { title: string } | null | undefined;
      return { kind, id, title, thumb_path, published, currentSeries: current?.title ?? null };
    });

  return (
    <div className="flex flex-col gap-10">
      <div className="flex items-center justify-between text-sm">
        <Link href="/admin/series" className="text-neutral-500 hover:text-neutral-900">← All series</Link>
        {series.published && (
          <Link href={`/art/series/${series.slug}`} className="underline">View on site</Link>
        )}
      </div>

      <SeriesForm series={series} />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg">In this series ({items.length})</h2>
        <AddToSeries seriesId={series.id} options={options} />
        <SeriesItems seriesId={series.id} items={items} />
      </section>

      <div className="border-t border-neutral-200 pt-6">
        <ConfirmDelete
          action={deleteSeries.bind(null, series.id)}
          label="Delete this series"
          confirmText="Delete this series? The art and posts in it are kept; they just won't be in a series anymore."
        />
      </div>
    </div>
  );
}
