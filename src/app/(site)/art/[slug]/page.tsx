import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CATEGORY_LABEL, CATEGORY_PATH } from "@/components/art/category-page";
import { BackToSection } from "@/components/art/section-memory";
import { ArtViewer, ViewerLink } from "@/components/art/art-viewer";
import { NewerOlderBar, SeriesSection } from "@/components/art/series-place";
import { Reactions } from "@/components/reactions";
import { getReactionEmojis } from "@/lib/reactions";
import { UnlessFromSeries } from "@/components/from-series";
import {
  formatArtDate,
  getAllArt,
  getArtSlugs,
  getArtworkBySlug,
  getNeighbors,
  getSeriesPlaces,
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
  const [places, neighbors, emojis] = await Promise.all([getSeriesPlaces(art), getNeighbors(art), getReactionEmojis()]);
  const afterReactions = emojis.length ? "mt-8" : "mt-16";
  const viewerItems = await viewerItemsFor(art, places[0] ?? null);

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      {/* Lines up with the title and description below the picture. */}
      <div className="mx-auto mb-4 max-w-2xl">
        <BackToSection fallback={{ path: CATEGORY_PATH[art.category], label: CATEGORY_LABEL[art.category] }} />
      </div>
      <figure>
        <ArtViewer items={viewerItems}>
          <ViewerLink artId={art.id} href={mediaUrl(art.image_path)} className="mx-auto block w-fit max-w-2xl cursor-zoom-in">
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
          {(art.made_on || art.category === "sketch") && (
            <p className="mt-1 text-sm text-neutral-500">
              {[formatArtDate(art.made_on), art.category === "sketch" ? "Sketch" : null].filter(Boolean).join(" · ")}
            </p>
          )}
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

      {emojis.length > 0 && (
        <div className="mx-auto mt-12 max-w-2xl">
          <Reactions kind="art" itemId={art.id} emojis={emojis} />
        </div>
      )}

      {/* Like writing: the series card always; Newer/Older too, unless it was opened from the series. */}
      {places.length ? (
        <>
          <SeriesSection places={places} className={afterReactions} />
          {/* Before the URL is known (first load of a prerendered page), Newer/Older shows. */}
          <Suspense fallback={<NewerOlder {...neighbors} className="mt-8" />}>
            <UnlessFromSeries>
              <NewerOlder {...neighbors} className="mt-8" />
            </UnlessFromSeries>
          </Suspense>
        </>
      ) : (
        <NewerOlder {...neighbors} className={afterReactions} />
      )}
      <div className="mx-auto mt-12 max-w-2xl">
        <Link href="/art" className="text-sm text-neutral-500 hover:text-neutral-900">← All art</Link>
      </div>
    </main>
  );
}

/**
 * What "click to enlarge" browses: the whole collection it's in (the series it
 * joined first), or all art if it's in no series. In a story only this piece, so
 * nobody skips ahead.
 */
async function viewerItemsFor(art: Artwork, place: SeriesPlace | null) {
  if (!place) return toViewerItems(await getAllArt());
  return place.series.isStory ? toViewerItems([art]) : toSeriesViewerItems(place.series.entries, place.series.slug);
}

type NeighborsProps = Awaited<ReturnType<typeof getNeighbors>> & { className: string };

/** Newer/Older piece in the same category (finished or sketch). */
function NewerOlder({ newer, older, className }: NeighborsProps) {
  const link = (piece: typeof newer) => piece && { href: `/art/${piece.slug}`, title: piece.title };
  return <NewerOlderBar newer={link(newer)} older={link(older)} label="More art" className={className} />;
}
