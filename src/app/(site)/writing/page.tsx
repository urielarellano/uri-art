import type { Metadata } from "next";
import { Pagination } from "@/components/pagination";
import { PostList } from "@/components/post-list";
import { getPostPage } from "@/lib/posts";

export const metadata: Metadata = { title: "Writing" };

export default async function WritingPage() {
  const { posts, totalPages } = await getPostPage(1);
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <h1 className="mb-12 text-3xl">Writing</h1>
      <PostList posts={posts} />
      <Pagination page={1} totalPages={totalPages} basePath="/writing" />
    </main>
  );
}
