import type { ArtItem } from "@/lib/art";
import { mediaUrl } from "@/lib/supabase/env";
import { ViewerLink } from "./art-viewer";

const THUMB_EDGE = 640;

/**
 * Masonry grid: every piece keeps its own shape, nothing is cropped.
 * Inside an <ArtViewer>, clicking a piece opens it full-screen.
 */
export function ArtGrid({ items }: { items: ArtItem[] }) {
  if (!items.length) return <p className="text-neutral-500">Nothing here yet.</p>;
  return (
    <ul className="columns-2 gap-4 sm:columns-3 lg:columns-4">
      {items.map((item) => (
        <li key={item.id} className="mb-4 break-inside-avoid">
          <ArtTile item={item} />
        </li>
      ))}
    </ul>
  );
}

/** `part` is its number in a story. */
export function ArtTile({ item, part }: { item: ArtItem; part?: number }) {
  const caption = part ? `${part}. ${item.title || "Untitled"}` : item.title;
  const size = thumbSize(item);
  return (
    <ViewerLink artId={item.id} href={`/art/${item.slug}`} className="group block">
      {item.thumb_path && (
        <img
          src={mediaUrl(item.thumb_path)}
          alt={item.title || "Untitled"}
          width={size?.width}
          height={size?.height}
          loading="lazy"
          className="h-auto w-full bg-neutral-100 transition-opacity group-hover:opacity-85"
        />
      )}
      {caption && <p className="mt-1.5 truncate text-sm text-neutral-600">{caption}</p>}
    </ViewerLink>
  );
}

/** Thumbnail size from the large image's size, so the page doesn't jump while loading. */
function thumbSize(item: ArtItem) {
  if (!item.image_width || !item.image_height) return undefined;
  const scale = Math.min(1, THUMB_EDGE / Math.max(item.image_width, item.image_height));
  return { width: Math.round(item.image_width * scale), height: Math.round(item.image_height * scale) };
}
