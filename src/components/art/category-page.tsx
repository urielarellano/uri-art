import { notFound, permanentRedirect } from "next/navigation";
import { Pagination, pageHref } from "@/components/pagination";
import { getAllArt, getArtPage, toViewerItems, type Category } from "@/lib/art";
import { ArtGrid } from "./art-grid";
import { ArtNav } from "./art-nav";
import { ArtViewer } from "./art-viewer";
import { RememberSection } from "./section-memory";

export const CATEGORY_LABEL = { finished: "Finished pieces", sketch: "Sketches" } as const;

export const CATEGORY_PATH = { finished: "/art/finished", sketch: "/art/sketches" } as const;

/** Full grid for one category, one page of it. Used by /art/finished and /art/sketches. */
export async function CategoryPage({ category, page }: { category: Category; page: number }) {
  const basePath = CATEGORY_PATH[category];
  const [{ items, totalPages }, all] = await Promise.all([getArtPage(category, page), getAllArt(category)]);
  if (page > totalPages) notFound();

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <ArtNav current={basePath} />
      <RememberSection
        path={pageHref(basePath, page)}
        label={page > 1 ? `${CATEGORY_LABEL[category]}, page ${page}` : CATEGORY_LABEL[category]}
      />
      {/* The viewer covers the whole category, not just this page of the grid. */}
      <ArtViewer items={toViewerItems(all)}>
        <ArtGrid items={items} />
      </ArtViewer>
      <Pagination page={page} totalPages={totalPages} basePath={basePath} />
    </main>
  );
}

/** For /art/x/page/[n]: validate n, send page 1 to the base URL. */
export function checkPageParam(category: Category, n: string): number {
  const page = Number(n);
  if (!Number.isInteger(page) || page < 1) notFound();
  if (page === 1) permanentRedirect(CATEGORY_PATH[category]);
  return page;
}

/** Sample page numbers for the build (always at least one). */
export async function pageParams(category: Category) {
  const { totalPages } = await getArtPage(category, 1);
  return Array.from({ length: Math.max(1, totalPages - 1) }, (_, i) => ({ n: String(i + 2) }));
}
