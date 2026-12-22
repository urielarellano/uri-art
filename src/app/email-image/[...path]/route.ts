import sharp from "sharp";
import { mediaUrl } from "@/lib/supabase/env";

/**
 * Email-sized copies of images, made when first asked for and then kept by
 * Vercel's cache (nothing extra is stored in Supabase). Emails link here
 * instead of the full-size file: /email-image/art/<id>/large.webp.
 * Only files in the media bucket's image folders can be asked for.
 */

/** Wide enough to look sharp on a phone; the email column is 550px. */
const WIDTH = 1200;
const QUALITY = 82;
/** Refuse to download anything bigger than this (our own uploads are around 1 MB). */
const MAX_BYTES = 15 * 1024 * 1024;
const FOLDERS = new Set(["art", "email", "post-thumbs", "series-covers", "home", "site"]);

export async function GET(_request: Request, { params }: RouteContext<"/email-image/[...path]">) {
  const { path: parts } = await params;
  const path = parts.join("/");
  // Upload paths look like "art/<hex id>/large.webp".
  if (!FOLDERS.has(parts[0]) || !/^[\w\-./]+$/.test(path) || path.includes("..") || path.length > 200) {
    return new Response("Not found", { status: 404 });
  }

  const source = await fetch(mediaUrl(path)).catch(() => null);
  if (!source) return new Response("Couldn't load the image.", { status: 502 });
  if (!source.ok) return new Response("Not found", { status: 404 });
  if (Number(source.headers.get("content-length") ?? 0) > MAX_BYTES) return new Response("Too large", { status: 413 });

  try {
    // JPEG, not WebP: some email apps (older Outlook and Apple Mail) can't show WebP.
    const image = await sharp(Buffer.from(await source.arrayBuffer()))
      .rotate()
      .resize({ width: WIDTH, withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: QUALITY, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/jpeg",
        // Upload paths never change what they point to, so this can be kept for good.
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return new Response("Couldn't read the image.", { status: 422 });
  }
}
