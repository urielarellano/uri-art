import Link from "next/link";
import { toSeriesViewerItems, type SeriesEntry } from "@/lib/art";
import { postInSeriesHref } from "@/lib/series-link";
import { mediaUrl } from "@/lib/supabase/env";
import { ArtTile } from "./art-grid";
import { ArtViewer } from "./art-viewer";
import { WritingBadge } from "./writing-badge";

/**
 * Artworks and posts of a series. Rows read left to right (unlike the masonry
 * grid, which fills column by column), because here the order is chosen.
 *
 * Collection: artworks open in the viewer, which also shows the posts.
 * Story: items are numbered and each opens its own page, to go through in order.
 * Posts always open their own page.
 */
export function SeriesGrid({ entries, isStory, slug }: { entries: SeriesEntry[]; isStory: boolean; slug: string }) {
  if (!entries.length) return <p className="text-neutral-500">Nothing here yet.</p>;
  const grid = (
    <ul className="grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {entries.map((entry, i) => {
        const part = isStory ? i + 1 : undefined;
        return (
          <li key={entry.id} className="min-w-0">
            {entry.kind === "art" ? <ArtTile item={entry} part={part} inSeries={slug} /> : <PostTile post={entry} part={part} seriesSlug={slug} />}
          </li>
        );
      })}
    </ul>
  );
  // Without a viewer around them, artworks link to their page.
  return isStory ? grid : <ArtViewer items={toSeriesViewerItems(entries, slug)}>{grid}</ArtViewer>;
}

function PostTile({ post, part, seriesSlug }: { post: Extract<SeriesEntry, { kind: "post" }>; part?: number; seriesSlug: string }) {
  const title = part ? `${part}. ${post.title}` : post.title;
  return (
    <Link href={postInSeriesHref(post.slug, seriesSlug)} className="group block">
      <div className="relative">
        {post.thumb_path ? (
          <img
            src={mediaUrl(post.thumb_path)}
            alt=""
            loading="lazy"
            className="h-auto min-h-10 w-full bg-neutral-100 object-cover transition-opacity group-hover:opacity-85"
          />
        ) : (
          <div className="flex aspect-[4/5] flex-col gap-3 overflow-hidden border border-neutral-200 p-4 pt-12 group-hover:border-neutral-900">
            <p className="break-words text-lg leading-snug">{title}</p>
            {post.excerpt && <p className="text-sm text-neutral-600">{post.excerpt}</p>}
          </div>
        )}
        <WritingBadge className="absolute left-2 top-2" />
      </div>
      {post.thumb_path && <p className="mt-1.5 truncate text-sm text-neutral-600">{title}</p>}
    </Link>
  );
}
