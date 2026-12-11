import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostBody } from "@/components/post-body";
import { PostImage } from "@/components/post-image";
import { mediaUrl } from "@/lib/supabase/env";
import { formatPostDate, getPostBySlug, getPublishedSlugs } from "@/lib/posts";
import { PostSkeleton } from "@/components/skeletons";

export async function generateStaticParams() {
  const slugs = await getPublishedSlugs();
  // Always return at least one sample so the build can check this route.
  return (slugs.length ? slugs : ["no-posts-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/writing/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt ?? undefined,
    openGraph: post.image_path ? { images: [mediaUrl(post.image_path)] } : undefined,
  };
}

/**
 * The frame renders right away; the part that depends on the URL loads inside
 * Suspense, so clicking between pages stays instant (Next.js "instant navigation").
 */
export default function PostPage({ params }: PageProps<"/writing/[slug]">) {
  return (
    <Suspense fallback={<PostSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/writing/[slug]">["params"] }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <article>
        {post.image_position !== "below" && <PostImage post={post} />}
        <h1 className="post-title mb-2!">{post.title}</h1>
        {post.published_at && (
          <time dateTime={post.published_at} className="block text-sm text-neutral-500">
            {formatPostDate(post.published_at)}
          </time>
        )}
        {post.image_position === "below" && <PostImage post={post} />}
        <div className="mb-12" />
        <PostBody html={post.content_html} />
      </article>
      <Link href="/writing" className="mt-20 block text-sm text-neutral-500 hover:text-neutral-900">
        ← All writing
      </Link>
    </main>
  );
}
