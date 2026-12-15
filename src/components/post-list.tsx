import Link from "next/link";
import { formatPostDate, type PostSummary } from "@/lib/posts";
import { mediaUrl } from "@/lib/supabase/env";

type YearGroup = { year: string | null; posts: PostSummary[] };

/**
 * Splits a newest-first list into runs by year. Years come from the UTC date,
 * like the dates shown under each title, so a post never sits under a year
 * that doesn't match its date. Posts without a date (none, normally) get no heading.
 */
function groupByYear(posts: PostSummary[]): YearGroup[] {
  const groups: YearGroup[] = [];
  for (const post of posts) {
    const year = post.published_at ? String(new Date(post.published_at).getUTCFullYear()) : null;
    const last = groups.at(-1);
    if (last && last.year === year) last.posts.push(post);
    else groups.push({ year, posts: [post] });
  }
  return groups;
}

/**
 * The writing list, with a year heading before each year's posts. Each page of
 * the list starts with the year of its first post, even if the year began on
 * an earlier page, so it's always clear which year you're in.
 */
export function PostList({ posts }: { posts: PostSummary[] }) {
  if (!posts.length) return <p className="text-neutral-500">Nothing here yet.</p>;
  return (
    <div className="flex flex-col gap-14">
      {groupByYear(posts).map((group) => (
        <section key={group.year ?? "undated"} aria-label={group.year ?? undefined}>
          {group.year && (
            <h2 className="mb-6 border-b border-neutral-200 pb-2 text-sm font-medium tracking-wide text-neutral-500">
              {group.year}
            </h2>
          )}
          <ul className="flex flex-col gap-10">
            {group.posts.map((post) => (
              <li key={post.id}>
                <PostRow post={post} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function PostRow({ post }: { post: PostSummary }) {
  return (
    <Link href={`/writing/${post.slug}`} className="group flex gap-5 sm:gap-6">
      {post.thumb_path && (
        <img
          src={mediaUrl(post.thumb_path)}
          alt=""
          loading="lazy"
          className="h-24 w-24 shrink-0 bg-neutral-100 object-cover transition-opacity group-hover:opacity-85 sm:h-32 sm:w-32"
        />
      )}
      <div className="min-w-0">
        {/* h3: the year above is the h2. */}
        <h3 className="text-xl group-hover:underline group-hover:underline-offset-4">{post.title}</h3>
        {post.published_at && (
          <time dateTime={post.published_at} className="mt-1 block text-sm text-neutral-500">
            {formatPostDate(post.published_at)}
          </time>
        )}
        {/* A step smaller and lighter than the title, at most 3 lines, so each post reads as one block. */}
        {post.excerpt && <p className="mt-2 line-clamp-3 text-[0.9375rem] leading-relaxed text-neutral-600">{post.excerpt}</p>}
      </div>
    </Link>
  );
}
