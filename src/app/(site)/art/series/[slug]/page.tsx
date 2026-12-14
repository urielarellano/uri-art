import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtNav } from "@/components/art/art-nav";
import { RememberSection } from "@/components/art/section-memory";
import { SeriesGrid } from "@/components/art/series-grid";
import { entryHref, getArtSlugs, getSeriesBySlug } from "@/lib/art";
import { seriesSize } from "@/lib/series";
import { GridSkeleton } from "@/components/skeletons";
import { mediaUrl } from "@/lib/supabase/env";

export async function generateStaticParams() {
  const { series } = await getArtSlugs();
  // Always return at least one sample so the build can check this route.
  return (series.length ? series : ["no-series-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/art/series/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesBySlug(slug);
  return series ? { title: series.title, description: series.description ?? undefined } : {};
}

/**
 * The frame renders right away; the part that depends on the URL loads inside
 * Suspense, so clicking between pages stays instant (Next.js "instant navigation").
 */
export default function SeriesPage({ params }: PageProps<"/art/series/[slug]">) {
  return (
    <Suspense fallback={<GridSkeleton current="/art/series" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/art/series/[slug]">["params"] }) {
  const { slug } = await params;
  const series = await getSeriesBySlug(slug);
  if (!series) notFound();
  const { entries, isStory } = series;
  const size = seriesSize(isStory, entries.length);

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <ArtNav current="/art/series" />
      <RememberSection path={`/art/series/${series.slug}`} label={series.title} />
      {/* Pulled up to sit right under the Art navigation. */}
      <Link href="/art/series" className="-mt-5 inline-block text-sm text-neutral-500 hover:text-neutral-900">
        ← All series
      </Link>
      <header className="mx-auto mt-8 flex max-w-2xl flex-col items-center text-center">
        {series.coverPath && (
          <img src={mediaUrl(series.coverPath)} alt="" className="mb-6 h-56 w-auto max-w-full object-contain" />
        )}
        <h2 className="max-w-full break-words text-3xl">{series.title}</h2>
        {entries.length > 0 && <p className="mt-2 text-sm text-neutral-500">{isStory ? `A story in ${size}` : size}</p>}
        {series.description && (
          <p className="mt-4 whitespace-pre-line leading-relaxed text-neutral-600">{series.description}</p>
        )}
        {isStory && entries.length > 0 && (
          <Link href={entryHref(entries[0], series.slug)} className="btn mt-6">Start reading</Link>
        )}
      </header>
      <div className="mt-14">
        <SeriesGrid entries={entries} isStory={isStory} slug={series.slug} />
      </div>
    </main>
  );
}
