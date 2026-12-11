import type { Metadata } from "next";
import { ArtNav } from "@/components/art/art-nav";
import { RememberSection } from "@/components/art/section-memory";
import { SeriesCards } from "@/components/art/series-cards";
import { getSeriesList } from "@/lib/art";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesListPage() {
  const series = await getSeriesList();
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <ArtNav current="/art/series" />
      <RememberSection path="/art/series" label="Series" />
      <SeriesCards series={series} />
    </main>
  );
}
