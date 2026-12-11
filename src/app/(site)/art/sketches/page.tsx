import type { Metadata } from "next";
import { CategoryPage } from "@/components/art/category-page";

export const metadata: Metadata = { title: "Sketches" };

export default function Page() {
  return <CategoryPage category="sketch" page={1} />;
}
