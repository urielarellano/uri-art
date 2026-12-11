import Link from "next/link";
import { formatPostDate, type PostSummary } from "@/lib/posts";
import { mediaUrl } from "@/lib/supabase/env";

export function PostList({ posts }: { posts: PostSummary[] }) {
  if (!posts.length) return <p className="text-neutral-500">Nothing here yet.</p>;
  return (
    <ul className="flex flex-col gap-10">
      {posts.map((post) => (
        <li key={post.id}>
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
              <h2 className="text-xl group-hover:underline group-hover:underline-offset-4">{post.title}</h2>
              {post.published_at && (
                <time dateTime={post.published_at} className="mt-1 block text-sm text-neutral-500">
                  {formatPostDate(post.published_at)}
                </time>
              )}
              {post.excerpt && <p className="mt-2 text-neutral-700">{post.excerpt}</p>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
