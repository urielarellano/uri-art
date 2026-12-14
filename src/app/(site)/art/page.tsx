import type { Metadata } from "next";
import Link from "next/link";
import { ArtGrid } from "@/components/art/art-grid";
import { ArtNav } from "@/components/art/art-nav";
import { ArtViewer } from "@/components/art/art-viewer";
import { RememberSection } from "@/components/art/section-memory";
import { SeriesCards } from "@/components/art/series-cards";
import { getAllArt, getArtPage, getSeriesList, toViewerItems } from "@/lib/art";

export const metadata: Metadata = { title: "Art" };

const PREVIEW = 8;

export default async function ArtPage() {
  const [finished, sketches, series, allArt] = await Promise.all([
    getArtPage("finished", 1),
    getArtPage("sketch", 1),
    getSeriesList(),
    getAllArt(),
  ]);

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <ArtNav />
      <RememberSection path="/art" label="Art" />
      <ArtViewer items={toViewerItems(allArt)}>
        <div className="flex flex-col gap-20">
          <Section title="Finished pieces" href="/art/finished" total={finished.total}>
            <ArtGrid items={finished.items.slice(0, PREVIEW)} />
          </Section>
          <Section title="Sketches" href="/art/sketches" total={sketches.total}>
            <ArtGrid items={sketches.items.slice(0, PREVIEW)} />
          </Section>
          {series.length > 0 && (
            <Section title="Series" href="/art/series" total={series.length}>
              <SeriesCards series={series.slice(0, 4)} />
            </Section>
          )}
        </div>
      </ArtViewer>
    </main>
  );
}

function Section({ title, href, total, children }: { title: string; href: string; total: number; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h2 className="text-xl">
          <Link href={href} className="hover:underline hover:underline-offset-4">{title}</Link>
        </h2>
        {total > 0 && (
          <Link href={href} className="text-sm text-neutral-500 hover:text-neutral-900">
            See all ({total}) →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
