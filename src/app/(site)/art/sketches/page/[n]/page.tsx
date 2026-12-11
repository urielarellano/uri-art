import type { Metadata } from "next";
import { CategoryPage, checkPageParam, pageParams } from "@/components/art/category-page";

export function generateStaticParams() {
  return pageParams("sketch");
}

export async function generateMetadata({ params }: PageProps<"/art/sketches/page/[n]">): Promise<Metadata> {
  const { n } = await params;
  return { title: `Sketches, page ${n}` };
}

export default async function Page({ params }: PageProps<"/art/sketches/page/[n]">) {
  const { n } = await params;
  return <CategoryPage category="sketch" page={checkPageParam("sketch", n)} />;
}
