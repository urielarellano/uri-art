import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { mediaUrl } from "@/lib/supabase/env";
import { createPost } from "../posts/editor-actions";
import { ImportForm } from "./import-form";

export default function AdminWritingPage() {
  return (
    <div className="flex flex-col gap-12">
      <section>
        <h1 className="mb-4 text-xl">New post</h1>
        <form action={createPost}>
          <button type="submit" className="btn">Start a post</button>
        </form>
      </section>
      <section>
        <h2 className="mb-4 text-xl">Import writing from Google Docs</h2>
        <ImportForm />
      </section>
      <section>
        <h2 className="mb-4 text-xl">Posts</h2>
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <PostList />
        </Suspense>
      </section>
    </div>
  );
}

async function PostList() {
  const { supabase } = await requireAdmin();
  const { data: posts, error } = await supabase
    .from("posts")
    .select("id, title, excerpt, published, updated_at, thumb_path")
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
            <span className="shrink-0 text-xs text-neutral-500">{p.published ? "Published" : "Draft"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
