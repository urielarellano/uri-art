import { Suspense } from "react";
import type { Metadata } from "next";
import { CategoryPage, checkPageParam, pageParams } from "@/components/art/category-page";
import { GridSkeleton } from "@/components/skeletons";

export function generateStaticParams() {
  return pageParams("sketch");
}

export async function generateMetadata({ params }: PageProps<"/art/sketches/page/[n]">): Promise<Metadata> {
  const { n } = await params;
  return { title: `Sketches, page ${n}` };
}

/**
 * The frame renders right away; the part that depends on the URL loads inside
 * Suspense, so clicking between pages stays instant (Next.js "instant navigation").
 */
export default function Page({ params }: PageProps<"/art/sketches/page/[n]">) {
  return (
    <Suspense fallback={<GridSkeleton current="/art/sketches" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/art/sketches/page/[n]">["params"] }) {
  const { n } = await params;
  return <CategoryPage category="sketch" page={checkPageParam("sketch", n)} />;
}
