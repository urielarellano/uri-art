import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Pagination } from "@/components/pagination";
import { PostList } from "@/components/post-list";
import { WritingNav } from "@/components/section-nav";
import { getPostPage } from "@/lib/posts";
import { PostListSkeleton } from "@/components/skeletons";

export async function generateStaticParams() {
  const { totalPages } = await getPostPage(1);
  // Always return at least one sample so the build can check this route.
  return Array.from({ length: Math.max(1, totalPages - 1) }, (_, i) => ({ n: String(i + 2) }));
}

export async function generateMetadata({ params }: PageProps<"/writing/page/[n]">): Promise<Metadata> {
  const { n } = await params;
  return { title: `Writing, page ${n}` };
}

/**
 * The frame renders right away; the part that depends on the URL loads inside
 * Suspense, so clicking between pages stays instant (Next.js "instant navigation").
 */
export default function WritingPageN({ params }: PageProps<"/writing/page/[n]">) {
  return (
    <Suspense fallback={<PostListSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/writing/page/[n]">["params"] }) {
  const { n } = await params;
  const page = Number(n);
  if (!Number.isInteger(page) || page < 1) notFound();
  if (page === 1) permanentRedirect("/writing");

  const { posts, totalPages } = await getPostPage(page);
  if (page > totalPages) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <WritingNav />
      <PostList posts={posts} />
      <Pagination page={page} totalPages={totalPages} basePath="/writing" />
    </main>
  );
}
