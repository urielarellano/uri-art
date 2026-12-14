import Link from "next/link";
import { toViewerItems, type SeriesEntry } from "@/lib/art";
import { mediaUrl } from "@/lib/supabase/env";
import { ArtTile } from "./art-grid";
import { ArtViewer } from "./art-viewer";

/**
 * Artworks and posts of a series. Rows read left to right (unlike the masonry
 * grid, which fills column by column), because here the order is chosen.
 * Artworks open in the viewer; posts open their own page.
 */
export function SeriesGrid({ entries }: { entries: SeriesEntry[] }) {
  if (!entries.length) return <p className="text-neutral-500">Nothing here yet.</p>;
  const art = entries.filter((e) => e.kind === "art");
  return (
    <ArtViewer items={toViewerItems(art)}>
      <ul className="grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {entries.map((entry) => (
          <li key={entry.id} className="min-w-0">
            {entry.kind === "art" ? <ArtTile item={entry} /> : <PostTile post={entry} />}
          </li>
        ))}
      </ul>
    </ArtViewer>
  );
}

function PostTile({ post }: { post: Extract<SeriesEntry, { kind: "post" }> }) {
  return (
    <Link href={`/writing/${post.slug}`} className="group block">
      {post.thumb_path ? (
        <img
          src={mediaUrl(post.thumb_path)}
          alt=""
          loading="lazy"
          className="h-auto w-full bg-neutral-100 transition-opacity group-hover:opacity-85"
        />
      ) : (
        <div className="flex aspect-[4/5] flex-col gap-3 overflow-hidden border border-neutral-200 p-4 group-hover:border-neutral-900">
          <p className="break-words text-lg leading-snug">{post.title}</p>
          {post.excerpt && <p className="text-sm text-neutral-600">{post.excerpt}</p>}
        </div>
      )}
      <p className="mt-1.5 truncate text-sm text-neutral-600">
        {post.thumb_path ? `${post.title} · ` : ""}
        <span className="text-neutral-400">Writing</span>
      </p>
    </Link>
  );
}
