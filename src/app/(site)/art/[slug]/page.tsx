import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CATEGORY_LABEL, CATEGORY_PATH } from "@/components/art/category-page";
import { BackToSection } from "@/components/art/section-memory";
import { ArtViewer, ViewerLink } from "@/components/art/art-viewer";
import { SeriesLine, SeriesSteps } from "@/components/art/series-place";
import { Chevron } from "@/components/chevron";
import {
  formatArtDate,
  getAllArt,
  getArtSlugs,
  getArtworkBySlug,
  getNeighbors,
  getSeriesPlace,
  toSeriesViewerItems,
  toViewerItems,
  type Artwork,
  type SeriesPlace,
} from "@/lib/art";
import { mediaUrl } from "@/lib/supabase/env";
import { PieceSkeleton } from "@/components/skeletons";

export async function generateStaticParams() {
  const { art } = await getArtSlugs();
  // Always return at least one sample so the build can check this route.
  return (art.length ? art : ["no-art-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/art/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const art = await getArtworkBySlug(slug);
  if (!art) return {};
  return {
    title: art.title || "Untitled",
    description: art.description ?? undefined,
    openGraph: { images: [mediaUrl(art.image_path)] },
  };
}

/**
 * The frame renders right away; the part that depends on the URL loads inside
 * Suspense, so clicking between pages stays instant (Next.js "instant navigation").
 */
export default function ArtworkPage({ params }: PageProps<"/art/[slug]">) {
  return (
    <Suspense fallback={<PieceSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/art/[slug]">["params"] }) {
  const { slug } = await params;
  // URL names are lowercase; /art/embodimentINSPIRATION still finds the piece.
  if (slug !== slug.toLowerCase()) permanentRedirect(`/art/${slug.toLowerCase()}`);
  const art = await getArtworkBySlug(slug);
  if (!art) notFound();
  const place = await getSeriesPlace(art);
  const viewerItems = await viewerItemsFor(art, place);

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      <div className="mb-4">
        <BackToSection fallback={{ path: CATEGORY_PATH[art.category], label: CATEGORY_LABEL[art.category] }} />
      </div>
      <figure>
        <ArtViewer items={viewerItems}>
          <ViewerLink artId={art.id} href={mediaUrl(art.image_path)} className="mx-auto block w-fit max-w-4xl cursor-zoom-in">
            <img
              src={mediaUrl(art.image_path)}
              alt={art.title || "Untitled"}
              width={art.image_width ?? undefined}
              height={art.image_height ?? undefined}
              // Leaves 17rem for the header above and the title below, so the title shows without scrolling.
              className="h-auto max-h-[max(16rem,calc(100svh-17rem))] w-auto max-w-full bg-neutral-100"
            />
            <span className="mt-2 block text-center text-xs text-neutral-500">(click to enlarge)</span>
          </ViewerLink>
        </ArtViewer>
        <figcaption className="mx-auto mt-8 max-w-2xl">
          {art.title && <h1 className="text-2xl">{art.title}</h1>}
          <p className="mt-1 text-sm text-neutral-500">
            {[formatArtDate(art.made_on), art.category === "sketch" ? "Sketch" : null].filter(Boolean).join(" · ")}
            {place && (
              <>
                {art.made_on || art.category === "sketch" ? " · " : ""}
                <SeriesLine place={place} />
              </>
            )}
          </p>
          {art.posts.length > 0 && (
            <p className="mt-1 text-sm text-neutral-500">
              In{" "}
              {art.posts.map((post, i) => (
                <span key={post.slug}>
                  {i > 0 && ", "}
                  <Link href={`/writing/${post.slug}`} className="underline underline-offset-2">{post.title}</Link>
                </span>
              ))}
            </p>
          )}
          {art.description && <p className="mt-6 whitespace-pre-line leading-relaxed text-neutral-800">{art.description}</p>}
        </figcaption>
      </figure>

      {place ? <SeriesSteps place={place} /> : <NewerOlder art={art} />}
    </main>
  );
}

/**
 * What "click to enlarge" browses: the whole collection it's in, or all art if
 * it's in no series. In a story only this piece, so nobody skips ahead.
 */
async function viewerItemsFor(art: Artwork, place: SeriesPlace | null) {
  if (!place) return toViewerItems(await getAllArt());
  return place.series.isStory ? toViewerItems([art]) : toSeriesViewerItems(place.series.entries);
}

async function NewerOlder({ art }: { art: Artwork }) {
  const { newer, older } = await getNeighbors(art);
  return (
    <nav className="mx-auto mt-16 flex max-w-2xl items-center justify-between gap-4 border-t border-neutral-200 pt-6 text-sm">
      {newer ? (
        <Link href={`/art/${newer.slug}`} className="group flex shrink-0 items-center gap-2">
          <Chevron direction="left" />
          <span className="leading-tight group-hover:underline">Newer <br />piece</span>
        </Link>
      ) : (
        <span />
      )}
      <Link href={CATEGORY_PATH[art.category]} className="text-center text-neutral-500 hover:text-neutral-900">
        All {CATEGORY_LABEL[art.category].toLowerCase()}
      </Link>
      {older ? (
        <Link href={`/art/${older.slug}`} className="group flex shrink-0 items-center gap-2 text-right">
          <span className="leading-tight group-hover:underline">Older <br />piece</span>
          <Chevron direction="right" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
