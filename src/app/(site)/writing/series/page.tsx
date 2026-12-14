import type { Metadata } from "next";
import { SeriesCards } from "@/components/art/series-cards";
import { WritingNav } from "@/components/section-nav";
import { getSeriesList } from "@/lib/art";

export const metadata: Metadata = { title: "Writing series" };

/** The series that have writing in them. They open the same series pages as under Art. */
export default async function WritingSeriesPage() {
  const series = (await getSeriesList()).filter((s) => s.postCount > 0);
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <WritingNav current="/writing/series" />
      <SeriesCards series={series} />
    </main>
  );
}
