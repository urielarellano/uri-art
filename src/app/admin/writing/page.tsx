import { Suspense } from "react";
import Link from "next/link";
import { LocalTime } from "@/components/admin/local-time";
import { NewSeriesForm } from "@/components/admin/new-series-form";
import { requireAdmin } from "@/lib/auth";
import { isScheduled } from "@/lib/publish-time";
import { mediaUrl } from "@/lib/supabase/env";
import { ImportForm } from "./import-form";
import { NewPostForm } from "./new-post-form";
import { NewWritingChoice } from "./new-writing-choice";

export default function AdminWritingPage() {
  return (
    <div className="flex flex-col gap-12">
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <NewWriting />
      </Suspense>
      <section>
        <h2 className="mb-4 text-xl">Posts</h2>
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <PostList />
        </Suspense>
      </section>
    </div>
  );
}

/** Both ways to add writing, each with a series picker. */
async function NewWriting() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("series").select("id, title").order("title");
  const series = data ?? [];
  return (
    <>
      <NewWritingChoice scratch={<NewPostForm series={series} />} importDoc={<ImportForm series={series} />} />
      <section>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-xl">Series</h2>
          <Link href="/admin/series" className="text-sm underline">Manage series</Link>
        </div>
        <NewSeriesForm kind="story" />
      </section>
    </>
  );
}

async function PostList() {
  const { supabase } = await requireAdmin();
  const { data: posts, error } = await supabase
    .from("posts")
    .select("id, title, excerpt, published, published_at, updated_at, thumb_path")
    .order("updated_at", { ascending: false });

  if (error) return <p className="text-sm text-red-700">Couldn&apos;t load posts: {error.message}</p>;
  if (!posts?.length) return <p className="text-sm text-neutral-500">No posts yet.</p>;
  return (
    <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
      {posts.map((p) => (
        <li key={p.id}>
          <Link href={`/admin/posts/${p.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-neutral-50">
            <span className="flex min-w-0 items-center gap-4">
              {p.thumb_path && (
                <img
                  src={mediaUrl(p.thumb_path)}
                  alt=""
                  loading="lazy"
                  className="h-14 w-14 shrink-0 rounded bg-neutral-100 object-cover"
                />
              )}
              <span className="min-w-0">
                <span className="block break-words">{p.title || "Untitled"}</span>
                {p.excerpt && <span className="block truncate text-sm text-neutral-500">{p.excerpt}</span>}
              </span>
            </span>
            <span className="shrink-0 text-xs text-neutral-500">{isScheduled(p) ? (
                <>
                  Scheduled for <LocalTime iso={p.published_at} />
                </>
              ) : p.published ? (
                "Published"
              ) : (
                "Draft"
              )}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
