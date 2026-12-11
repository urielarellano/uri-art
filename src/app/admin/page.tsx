import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ImportForm } from "./import-form";

export default function AdminHome() {
  return (
    <div className="flex flex-col gap-12">
      <section>
        <h1 className="mb-4 text-xl">Import writing from Google Docs</h1>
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
    .select("id, title, published, updated_at")
    .order("updated_at", { ascending: false });

  if (error) return <p className="text-sm text-red-700">Couldn&apos;t load posts: {error.message}</p>;
  if (!posts?.length) return <p className="text-sm text-neutral-500">No posts yet.</p>;
  return (
    <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
      {posts.map((p) => (
        <li key={p.id}>
          <Link href={`/admin/posts/${p.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-neutral-50">
            <span>{p.title}</span>
            <span className="shrink-0 text-xs text-neutral-500">{p.published ? "Published" : "Draft"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
