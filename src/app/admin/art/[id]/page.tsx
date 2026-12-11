import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { mediaUrl } from "@/lib/supabase/env";
import { ArtworkForm } from "./artwork-form";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteArtwork } from "../actions";

export default function EditArtPage({ params }: PageProps<"/admin/art/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      <ArtEditor params={params} />
    </Suspense>
  );
}

async function ArtEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [{ data: art }, { data: series }] = await Promise.all([
    supabase
      .from("artworks")
      .select("id, title, slug, description, category, series_id, made_on, published, image_path, image_width, image_height")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("series").select("id, title").order("title"),
  ]);
  if (!art) notFound();

  return (
    <div className="flex flex-col gap-8">
      <Link href="/admin/art" className="text-sm text-neutral-500 hover:text-neutral-900">← All art</Link>
      <a href={mediaUrl(art.image_path)} target="_blank" rel="noopener" className="block">
        <img
          src={mediaUrl(art.image_path)}
          alt={art.title}
          width={art.image_width ?? undefined}
          height={art.image_height ?? undefined}
          className="mx-auto max-h-[70vh] w-auto rounded bg-neutral-100"
        />
      </a>
      <ArtworkForm art={art} series={series ?? []} />
      <div className="border-t border-neutral-200 pt-6">
        <ConfirmDelete
          action={deleteArtwork.bind(null, art.id)}
          label="Delete this piece"
          confirmText="Delete this piece? The uploaded images are removed too."
        />
      </div>
    </div>
  );
}
