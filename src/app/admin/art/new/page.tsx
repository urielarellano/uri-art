import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { UploadForm } from "./upload-form";

export default function NewArtPage() {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/art" className="text-sm text-neutral-500 hover:text-neutral-900">← All art</Link>
      <h1 className="text-xl">Upload art</h1>
      <p className="text-sm text-neutral-500">
        Pictures are resized on this device before uploading (large version up to 2560px, plus a thumbnail). Keep
        your original files as your backup.
      </p>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <UploadFormWithSeries />
      </Suspense>
    </div>
  );
}

async function UploadFormWithSeries() {
  const { supabase } = await requireAdmin();
  const { data: series } = await supabase.from("series").select("id, title").order("title");
  return <UploadForm series={series ?? []} />;
}
