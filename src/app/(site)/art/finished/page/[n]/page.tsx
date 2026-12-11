import type { Metadata } from "next";
import { CategoryPage, checkPageParam, pageParams } from "@/components/art/category-page";

export function generateStaticParams() {
  return pageParams("finished");
}

export async function generateMetadata({ params }: PageProps<"/art/finished/page/[n]">): Promise<Metadata> {
  const { n } = await params;
  return { title: `Finished pieces, page ${n}` };
}

export default async function Page({ params }: PageProps<"/art/finished/page/[n]">) {
  const { n } = await params;
  return <CategoryPage category="finished" page={checkPageParam("finished", n)} />;
}
