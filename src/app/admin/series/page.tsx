import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export default function AdminSeriesPage() {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/art" className="text-sm text-neutral-500 hover:text-neutral-900">← All art</Link>
      <h1 className="text-xl">Series</h1>
      <p className="text-sm text-neutral-500">To make a new series, choose &ldquo;+ New series…&rdquo; when uploading.</p>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <SeriesList />
      </Suspense>
    </div>
  );
}

async function SeriesList() {
  const { supabase } = await requireAdmin();
  const { data: series, error } = await supabase
    .from("series")
    .select("id, title, published, artworks(count), posts(count)")
    .order("title");
  if (error) return <p className="text-sm text-red-700">Couldn&apos;t load series: {error.message}</p>;
  if (!series?.length) return <p className="text-sm text-neutral-500">No series yet.</p>;

  return (
    <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
      {series.map((s) => {
        const count = (s.artworks[0]?.count ?? 0) + (s.posts[0]?.count ?? 0);
        return (
          <li key={s.id}>
            <Link href={`/admin/series/${s.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-neutral-50">
              <span>{s.title}</span>
              <span className="shrink-0 text-xs text-neutral-500">
                {count} item{count === 1 ? "" : "s"} · {s.published ? "Published" : "Hidden"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
