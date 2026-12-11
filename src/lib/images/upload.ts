import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/supabase/env";
import { LARGE_EDGE, THUMB_EDGE, loadImage, randomId, resizeImage } from "./resize";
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

/** Default title from a file name: "my_drawing-2.png" -> "my drawing 2". */
export function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
}
