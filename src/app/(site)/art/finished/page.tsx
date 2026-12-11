import type { Metadata } from "next";
import { CategoryPage } from "@/components/art/category-page";

export const metadata: Metadata = { title: "Finished pieces" };

export default function Page() {
  return <CategoryPage category="finished" page={1} />;
}
