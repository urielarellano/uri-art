import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { highestNumber, trailingNumber } from "@/lib/images/upload";
import { UploadForm } from "./upload-form";

/** ?series=<id> preselects a series (used by "Upload new art" on a series page). */
export default function NewArtPage({ searchParams }: PageProps<"/admin/art/new">) {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/art" className="text-sm text-neutral-500 hover:text-neutral-900">← All art</Link>
      <h1 className="text-xl">Upload art</h1>
      <p className="text-sm text-neutral-500">
        Pictures are resized on this device before uploading (large version up to 2560px, plus a thumbnail). Keep
        your original files as your backup.
      </p>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <UploadFormWithSeries searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function UploadFormWithSeries({ searchParams }: Pick<PageProps<"/admin/art/new">, "searchParams">) {
  const { series: wanted } = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data: series }, { data: sketches }] = await Promise.all([
    supabase.from("series").select("id, title").order("title"),
    // Drafts too, so a number isn't reused.
    supabase.from("artworks").select("title").eq("category", "sketch"),
  ]);
  const preset = series?.find((s) => s.id === wanted)?.id;
  const lastSketch = highestNumber((sketches ?? []).map((s) => trailingNumber(s.title)));
  return <UploadForm key={preset} series={series ?? []} presetSeriesId={preset} lastSketch={lastSketch} />;
}
