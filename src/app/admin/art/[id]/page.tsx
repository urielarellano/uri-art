import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { seriesOf, toViewerItems } from "@/lib/art";
import { ITEM_SERIES, seriesOfAdmin } from "@/lib/series-admin";
import { LocalTime } from "@/components/admin/local-time";
import { SeriesMembership } from "@/components/admin/series-membership";
import { mediaUrl } from "@/lib/supabase/env";
import { ArtViewer, ViewerLink } from "@/components/art/art-viewer";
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
      .select(`id, title, slug, description, category, made_on, published, published_at, image_path, image_width, image_height, ${ITEM_SERIES}, posts(title, slug, published)`)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("series").select("id, title").order("title"),
  ]);
  if (!art) notFound();
  const memberOf = seriesOfAdmin(art.series_items);
  const viewerItems = toViewerItems([
    {
      ...art,
      series: seriesOf(art.series_items),
      posts: (art.posts as { title: string; slug: string; published: boolean }[]).filter((p) => p.published),
    },
  ]).map((v) => ({ ...v, hasPage: art.published }));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between gap-4 text-sm">
        <Link href="/admin/art" className="text-neutral-500 hover:text-neutral-900">← All art</Link>
        <div className="flex items-center gap-5">
          {art.published ? (
            <>
              {art.published_at && (
                <span className="text-neutral-500">
                  Published <LocalTime iso={art.published_at} />
                </span>
              )}
              <Link href={`/art/${art.slug}`} className="underline">View on site</Link>
            </>
          ) : (
            <span className="text-neutral-500">Draft</span>
          )}
          <ConfirmDelete
            action={deleteArtwork.bind(null, art.id)}
            label="Delete piece"
            confirmText="Are you sure you want to delete this piece? The uploaded images are removed too."
          />
        </div>
      </div>
      <ArtViewer items={viewerItems}>
        <ViewerLink artId={art.id} href={mediaUrl(art.image_path)} className="mx-auto block w-fit cursor-zoom-in">
          <img
            src={mediaUrl(art.image_path)}
            alt={art.title || "Untitled"}
            width={art.image_width ?? undefined}
            height={art.image_height ?? undefined}
            className="max-h-[70vh] w-auto rounded bg-neutral-100"
          />
        </ViewerLink>
      </ArtViewer>
      <SeriesMembership item={{ kind: "art", id: art.id }} current={memberOf} series={series ?? []} />
      <ArtworkForm art={art} />
    </div>
  );
}
