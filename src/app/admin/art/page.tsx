import { Suspense } from "react";
import Link from "next/link";
import { NewSeriesForm } from "@/components/admin/new-series-form";
import { ADMIN_ART_FIRST_PAGE, artMonths, parseArtFilters, queryAdminArt } from "@/lib/admin-art";
import { requireAdmin } from "@/lib/auth";
import { ArtFiltersBar } from "./art-filters";
import { ArtGridMore } from "./art-grid-more";

export default function AdminArtPage({ searchParams }: PageProps<"/admin/art">) {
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
        <ArtGrid searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ArtGrid({ searchParams }: { searchParams: PageProps<"/admin/art">["searchParams"] }) {
  const filters = parseArtFilters(await searchParams);
  const { supabase } = await requireAdmin();
  // The page, the series list and the months are fetched together.
  const [{ tiles, total, error }, { data: series }, months] = await Promise.all([
    queryAdminArt(supabase, filters, 0, ADMIN_ART_FIRST_PAGE),
    supabase.from("series").select("id, title").order("title"),
    artMonths(supabase),
  ]);
  const filtered = Boolean(filters.category || filters.series || filters.year || filters.month);

  return (
    <div className="flex flex-col gap-6">
      <ArtFiltersBar filters={filters} series={series ?? []} months={months} />
      {error ? (
        <p className="text-sm text-red-700">Couldn&apos;t load art: {error}</p>
      ) : !tiles.length ? (
        <p className="text-sm text-neutral-500">{filtered ? "No art matches those filters." : "Nothing uploaded yet."}</p>
      ) : (
        // Starts over when the filters change.
        <ArtGridMore key={JSON.stringify(filters)} initial={tiles} total={total} filters={filters} />
      )}
    </div>
  );
}
