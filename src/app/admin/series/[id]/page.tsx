import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { requireAdmin } from "@/lib/auth";
import { mediaUrl } from "@/lib/supabase/env";
import { deleteSeries } from "../../art/actions";
import { SeriesForm } from "./series-form";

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
  const { data: series } = await supabase
    .from("series")
    .select("id, title, slug, description, published, artworks(id, title, thumb_path, published, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!series) notFound();
  const pieces = ((series.artworks ?? []) as { id: string; title: string; thumb_path: string | null; published: boolean; created_at: string }[])
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div className="flex flex-col gap-10">
      <div className="flex items-center justify-between text-sm">
        <Link href="/admin/series" className="text-neutral-500 hover:text-neutral-900">← All series</Link>
        {series.published && (
          <Link href={`/art/series/${series.slug}`} className="underline">View on site</Link>
        )}
      </div>

      <SeriesForm series={series} />

      <section>
        <h2 className="mb-3 text-sm">Pieces in this series ({pieces.length})</h2>
        {pieces.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {pieces.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/art/${p.id}`} className="block">
                  <div className="aspect-square overflow-hidden rounded bg-neutral-100">
                    {p.thumb_path && <img src={mediaUrl(p.thumb_path)} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <p className="mt-1 truncate text-xs">{p.title || "Untitled"}{p.published ? "" : " (draft)"}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">No pieces yet. Pick this series when uploading or editing a piece.</p>
        )}
      </section>

      <div className="border-t border-neutral-200 pt-6">
        <ConfirmDelete
          action={deleteSeries.bind(null, series.id)}
          label="Delete this series"
          confirmText="Delete this series? The pieces in it are kept; they just won't be in a series anymore."
        />
      </div>
    </div>
  );
}
