import { Suspense } from "react";
import type { Metadata } from "next";
import { CategoryPage, checkPageParam, pageParams } from "@/components/art/category-page";
import { GridSkeleton } from "@/components/skeletons";

export function generateStaticParams() {
  return pageParams("finished");
}

export async function generateMetadata({ params }: PageProps<"/art/finished/page/[n]">): Promise<Metadata> {
  const { n } = await params;
  return { title: `Finished pieces, page ${n}` };
}

/**
 * The frame renders right away; the part that depends on the URL loads inside
 * Suspense, so clicking between pages stays instant (Next.js "instant navigation").
 */
export default function Page({ params }: PageProps<"/art/finished/page/[n]">) {
  return (
    <Suspense fallback={<GridSkeleton current="/art/finished" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/art/finished/page/[n]">["params"] }) {
  const { n } = await params;
  return <CategoryPage category="finished" page={checkPageParam("finished", n)} />;
}
