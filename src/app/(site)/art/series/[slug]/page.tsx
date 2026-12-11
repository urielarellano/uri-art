import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArtGrid } from "@/components/art/art-grid";
import { ArtNav } from "@/components/art/art-nav";
import { RememberSection } from "@/components/art/section-memory";
import { getArtSlugs, getSeriesBySlug } from "@/lib/art";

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

export default async function SeriesPage({ params }: PageProps<"/art/series/[slug]">) {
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
        <ArtGrid items={series.items} />
      </div>
    </main>
  );
}
