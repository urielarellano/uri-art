import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtPost } from "@/components/art-post";
import { SeriesLine, SeriesSteps } from "@/components/art/series-place";
import { PostBody } from "@/components/post-body";
import { PostImage } from "@/components/post-image";
import { getArtByIds, getSeriesPlace } from "@/lib/art";
import { artIdsIn } from "@/lib/post-doc";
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
  const [firstArt] = post.body && !post.image_path ? await getArtByIds(artIdsIn(post.body)) : [];
  const image = post.image_path ?? firstArt?.image_path;
  return {
    title: post.title,
    description: post.excerpt ?? undefined,
    openGraph: image ? { images: [mediaUrl(image)] } : undefined,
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
  const place = await getSeriesPlace(post);

  const heading = (
    <>
      <h1 className="post-title mb-2!">{post.title}</h1>
      {post.published_at && (
        <time dateTime={post.published_at} className="block text-sm text-neutral-500">
          {formatPostDate(post.published_at)}
        </time>
      )}
      {place && <p className="mt-1 text-sm text-neutral-500"><SeriesLine place={place} /></p>}
    </>
  );
  const footer = (
    <>
      {place && <SeriesSteps place={place} />}
      <div className={`mx-auto max-w-2xl ${place ? "mt-12" : "mt-20"}`}>
        <Link href="/writing" className="text-sm text-neutral-500 hover:text-neutral-900">← All writing</Link>
      </div>
    </>
  );

  if (post.body) {
    return (
      <main className="mx-auto w-full max-w-4xl px-6 py-12">
        <article>
          <header className="mx-auto mb-12 max-w-2xl">
            {heading}
          </header>
          <ArtPost doc={post.body} art={await getArtByIds(artIdsIn(post.body))} />
        </article>
        {footer}
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <article>
        {post.image_position !== "below" && <PostImage post={post} />}
        {heading}
        {post.image_position === "below" && <PostImage post={post} />}
        <div className="mb-12" />
        <PostBody html={post.content_html} />
      </article>
      {footer}
    </main>
  );
}
