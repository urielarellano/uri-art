"use server";

import { getArtPage, type ArtItem, type Category } from "@/lib/art";

/** One more page of a category's grid, for its "Load more" button (cached like the pages). */
export async function loadArtPage(category: Category, page: number): Promise<ArtItem[]> {
  if ((category !== "finished" && category !== "sketch") || !Number.isInteger(page) || page < 1 || page > 10_000) {
    return [];
  }
  return (await getArtPage(category, page)).items;
}
