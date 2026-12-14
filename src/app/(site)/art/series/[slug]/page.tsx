import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArtNav } from "@/components/art/art-nav";
import { RememberSection } from "@/components/art/section-memory";
import { SeriesGrid } from "@/components/art/series-grid";
import { getArtSlugs, getSeriesBySlug } from "@/lib/art";
import { GridSkeleton } from "@/components/skeletons";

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

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <ArtNav current="/art/series" />
      <RememberSection path={`/art/series/${series.slug}`} label={series.title} />
      <h2 className="text-2xl">{series.title}</h2>
      {series.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-neutral-600">{series.description}</p>}
      <div className="mt-10">
        <SeriesGrid entries={series.entries} />
      </div>
    </main>
  );
}
