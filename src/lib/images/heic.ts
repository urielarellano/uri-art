/**
 * iPhone photos (HEIC/HEIF) that the browser can't read itself: Safari can,
 * Chrome and Firefox can't. Those are converted in the browser to a
 * high-quality JPEG before anything else happens, so the preview and the
 * usual resize to WebP (resize.ts) work the same as for any other picture.
 */

/** What the file picker accepts: any image, plus HEIC, which some systems don't count as one. */
export const IMAGE_ACCEPT = "image/*,.heic,.heif";

/** JPEG quality of the converted copy: high, since it's resized and compressed again afterwards. */
const QUALITY = 0.95;

export function isHeicFile(file: File): boolean {
  return /^image\/hei[cf](-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

/**
 * The file itself if the browser can show it, otherwise a JPEG copy of it.
 * The decoder (about 3 MB) loads only the first time a HEIC file needs it,
 * and runs in a background worker, so the page stays responsive.
 */
export async function readableImage(file: File): Promise<File> {
  if (!isHeicFile(file) || (await browserCanRead(file))) return file;
  try {
    const { heicTo } = await import("heic-to");
    const jpeg = await heicTo({ blob: file, type: "image/jpeg", quality: QUALITY });
    return new File([jpeg], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch {
    throw new Error(`Couldn't read "${file.name}". Try exporting it as JPEG.`);
  }
}

async function browserCanRead(file: File): Promise<boolean> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}
