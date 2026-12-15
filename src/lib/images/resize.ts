/**
 * Browser-side image resizing, so big exports (often 10-30 MB) never leave the
 * device at full size. Uploads stay fast on a phone, storage stays small.
 */

export type ResizedImage = {
  blob: Blob;
  width: number;
  height: number;
  ext: "webp" | "jpg";
};

/** Large version for viewing and downloads. */
export const LARGE_EDGE = 2560;
/** Small version for grids and lists. */
export const THUMB_EDGE = 640;

export async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error(`Couldn't read "${file.name}". Try exporting it as PNG or JPEG.`);
  } finally {
    // Safe: the decoded image stays usable after the URL is revoked.
    URL.revokeObjectURL(url);
  }
}

/**
 * Scale so the longest side is at most maxEdge (never upscale), then encode
 * as WebP, or JPEG on browsers that can't encode WebP.
 */
export async function resizeImage(img: HTMLImageElement, maxEdge: number, quality: number): Promise<ResizedImage> {
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  // Halve in steps first: one big jump down looks jagged.
  let source: CanvasImageSource = img;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  while (sw / 2 >= width * 1.2) {
    const step = makeCanvas(Math.round(sw / 2), Math.round(sh / 2));
    step.ctx.drawImage(source, 0, 0, step.canvas.width, step.canvas.height);
    source = step.canvas;
    sw = step.canvas.width;
    sh = step.canvas.height;
  }

  const final = makeCanvas(width, height);
  final.ctx.drawImage(source, 0, 0, width, height);

  const webp = await toBlob(final.canvas, "image/webp", quality);
  if (webp?.type === "image/webp") return { blob: webp, width, height, ext: "webp" };

  // JPEG has no transparency: put the art on white instead of black.
  const flat = makeCanvas(width, height);
  flat.ctx.fillStyle = "#ffffff";
  flat.ctx.fillRect(0, 0, width, height);
  flat.ctx.drawImage(final.canvas, 0, 0);
  const jpeg = await toBlob(flat.canvas, "image/jpeg", quality);
  if (!jpeg) throw new Error("This browser couldn't process the image.");
  return { blob: jpeg, width, height, ext: "jpg" };
}

/** Link previews (Open Graph): the size Facebook, iMessage, Slack etc. show best. */
export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

/**
 * A link preview image: cropped from the middle to exactly 1200×630 and saved
 * as JPEG, which every app shows (some don't show WebP previews), at a size
 * small enough for apps that skip big images.
 */
export async function previewImage(img: HTMLImageElement): Promise<Blob> {
  const w = PREVIEW_WIDTH;
  const h = PREVIEW_HEIGHT;
  // Scale to cover the whole frame, then crop the overflow equally from both sides.
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.naturalWidth - sw) / 2;
  const sy = (img.naturalHeight - sh) / 2;

  // Halve in steps first (like resizeImage), so big images don't come out jagged.
  // k: how much the working copy is scaled from the original.
  let source: CanvasImageSource = img;
  let k = 1;
  while ((sw * k) / 2 >= w * 1.2) {
    k /= 2;
    const step = makeCanvas(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
    step.ctx.drawImage(source, 0, 0, step.canvas.width, step.canvas.height);
    source = step.canvas;
  }

  const final = makeCanvas(w, h);
  // JPEG has no transparency: transparent parts become white.
  final.ctx.fillStyle = "#ffffff";
  final.ctx.fillRect(0, 0, w, h);
  final.ctx.drawImage(source, sx * k, sy * k, sw * k, sh * k, 0, 0, w, h);
  const jpeg = await toBlob(final.canvas, "image/jpeg", 0.85);
  if (!jpeg) throw new Error("This browser couldn't process the image.");
  return jpeg;
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser couldn't process the image.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Random folder name. Works on plain http too (e.g. testing from a phone on wifi). */
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
