import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/supabase/env";
import { LARGE_EDGE, PREVIEW_HEIGHT, PREVIEW_WIDTH, THUMB_EDGE, loadImage, previewImage, randomId, resizeImage } from "./resize";
import type { ImageFolder } from "./paths";

export type UploadedImage = {
  imagePath: string;
  thumbPath: string;
  width: number;
  height: number;
};

/**
 * Resize a picked file into a large version and a thumbnail, and upload both
 * straight from the browser to Supabase Storage as the logged-in admin.
 * `folder` is the top-level folder in the media bucket.
 */
export async function uploadImageSet(file: File, folder: ImageFolder): Promise<UploadedImage> {
  const img = await loadImage(file);
  const large = await resizeImage(img, LARGE_EDGE, 0.9);
  const thumb = await resizeImage(img, THUMB_EDGE, 0.82);

  const dir = `${folder}/${randomId()}`;
  const imagePath = `${dir}/large.${large.ext}`;
  const thumbPath = `${dir}/thumb.${thumb.ext}`;

  const storage = createClient().storage.from(MEDIA_BUCKET);
  for (const [path, part] of [
    [imagePath, large],
    [thumbPath, thumb],
  ] as const) {
    const { error } = await storage.upload(path, part.blob, {
      contentType: part.blob.type,
      cacheControl: "31536000",
    });
    if (error) throw new Error(`Upload failed for "${file.name}": ${error.message}`);
  }
  return { imagePath, thumbPath, width: large.width, height: large.height };
}

/**
 * The link preview image: one 1200×630 JPEG in "site/<id>/preview.jpg" (see
 * previewImage). There's no separate thumbnail, so thumbPath is the same file.
 */
export async function uploadLinkPreview(file: File): Promise<UploadedImage> {
  const blob = await previewImage(await loadImage(file));
  const imagePath = `site/${randomId()}/preview.jpg`;
  const { error } = await createClient()
    .storage.from(MEDIA_BUCKET)
    .upload(imagePath, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(`Upload failed for "${file.name}": ${error.message}`);
  return { imagePath, thumbPath: imagePath, width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT };
}

/**
 * The number a title ends with, as typed ("Sketch 035" -> "035"), or null.
 * Used to show the last sketch number when uploading.
 */
export function trailingNumber(title: string): string | null {
  return title.match(/(\d+)\s*$/)?.[1] ?? null;
}

/** The highest of these numbers (compared as numbers, kept as typed), or null. */
export function highestNumber(numbers: (string | null)[]): string | null {
  let best: string | null = null;
  for (const n of numbers) if (n !== null && (best === null || Number(n) > Number(best))) best = n;
  return best;
}

/** Default title from a file name: "my_drawing-2.png" -> "my drawing 2". */
export function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
}
