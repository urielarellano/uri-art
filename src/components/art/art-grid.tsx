import type { ArtItem } from "@/lib/art";
import { artInSeriesHref } from "@/lib/series-link";
import { mediaUrl } from "@/lib/supabase/env";
import { ViewerLink } from "./art-viewer";

const THUMB_EDGE = 640;

/** Columns per screen size; each layout is shown only at its size. */
const LAYOUTS = [
  { columns: 2, className: "flex sm:hidden" },
  { columns: 3, className: "hidden sm:flex lg:hidden" },
  { columns: 4, className: "hidden lg:flex" },
] as const;

/**
 * Masonry grid: every piece keeps its own shape, nothing is cropped.
 * Pieces go left to right across the top, like reading: each one goes into
 * the column that is shortest so far (from the pictures' known shapes), so
 * the order stays newest first along the rows. CSS columns would instead
 * fill the first column top to bottom, which scrambles the order.
 * Inside an <ArtViewer>, clicking a piece opens it full-screen.
 */
export function ArtGrid({ items }: { items: ArtItem[] }) {
  if (!items.length) return <p className="text-neutral-500">Nothing here yet.</p>;
  return (
    <>
      {LAYOUTS.map(({ columns, className }) => (
        <div key={columns} className={`${className} items-start gap-4`}>
          {intoColumns(items, columns).map((column, i) => (
            <ul key={i} className="flex min-w-0 flex-1 flex-col gap-4">
              {column.map((item) => (
                <li key={item.id}>
                  <ArtTile item={item} />
                </li>
              ))}
            </ul>
          ))}
        </div>
      ))}
    </>
  );
}

/** Each piece into the shortest column so far, measured in heights per unit of width. */
function intoColumns(items: ArtItem[], count: number): ArtItem[][] {
  const columns: ArtItem[][] = Array.from({ length: count }, () => []);
  const heights = new Array<number>(count).fill(0);
  for (const item of items) {
    // Ties go to the leftmost column, so the first row fills left to right.
    const shortest = heights.indexOf(Math.min(...heights));
    columns[shortest].push(item);
    const ratio = item.image_width && item.image_height ? item.image_height / item.image_width : 1;
    heights[shortest] += ratio + TILE_EXTRA;
  }
  return columns;
}

/** Room a caption and the gap take, as a share of a column's width (about 2rem on a ~15rem column). */
const TILE_EXTRA = 0.12;

/** `part` is its number in a story; `inSeries` (a series' slug) links its page as opened from that series. */
export function ArtTile({ item, part, inSeries }: { item: ArtItem; part?: number; inSeries?: string }) {
  const caption = part ? `${part}. ${item.title || "Untitled"}` : item.title;
  const size = thumbSize(item);
  return (
    <ViewerLink artId={item.id} href={inSeries ? artInSeriesHref(item.slug, inSeries) : `/art/${item.slug}`} className="group block">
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
