import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtPost } from "@/components/art-post";
import { NewerOlderBar, SeriesSection } from "@/components/art/series-place";
import { Reactions } from "@/components/reactions";
import { getReactionEmojis } from "@/lib/reactions";
import { PostBody } from "@/components/post-body";
import { PostImage } from "@/components/post-image";
import { UnlessFromSeries } from "@/components/from-series";
import { getArtByIds, getSeriesPlaces } from "@/lib/art";
import { artIdsIn } from "@/lib/post-doc";
import { mediaUrl } from "@/lib/supabase/env";
import { formatPostDate, getPostBySlug, getPostNeighbors, getPublishedSlugs, type PostLink } from "@/lib/posts";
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
  const [places, neighbors, emojis] = await Promise.all([getSeriesPlaces(post), getPostNeighbors(post), getReactionEmojis()]);
  const afterReactions = emojis.length ? "mt-8" : "mt-16";

  const heading = (
    <>
      <h1 className="post-title mb-2!">{post.title}</h1>
      {post.published_at && (
        <time dateTime={post.published_at} className="block text-sm text-neutral-500">
          {formatPostDate(post.published_at)}
        </time>
      )}
    </>
  );
  // A writing in a series always shows its series card (with Previous/Next).
  // Newer/Older through all writing shows too, unless it was opened from the
  // series: then the card is the way forward.
  const footer = (
    <>
      {emojis.length > 0 && (
        <div className="mt-16">
          <Reactions kind="post" itemId={post.id} emojis={emojis} />
        </div>
      )}
      {places.length ? (
        <>
          <SeriesSection places={places} className={afterReactions} />
          {/* Before the URL is known (first load of a prerendered page), Newer/Older shows. */}
          <Suspense fallback={<WritingSteps {...neighbors} className="mt-8" />}>
            <UnlessFromSeries>
              <WritingSteps {...neighbors} className="mt-8" />
            </UnlessFromSeries>
          </Suspense>
        </>
      ) : (
        <WritingSteps {...neighbors} className={afterReactions} />
      )}
      <div className="mx-auto mt-12 max-w-2xl">
        <Link href="/writing" className="text-sm text-neutral-500 hover:text-neutral-900">← All writing</Link>
      </div>
    </>
  );

  // Every post is one text-wide column; its thumbnail comes first, then the title.
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <article>
        <PostImage post={post} />
        <header className="mb-12">{heading}</header>
        {post.body ? (
          <ArtPost doc={post.body} art={await getArtByIds(artIdsIn(post.body))} />
        ) : (
          <PostBody html={post.content_html} />
        )}
      </article>
      {footer}
    </main>
  );
}

/** Newer/Older through all writing, in the order of the writing list. */
function WritingSteps({ newer, older, className }: { newer: PostLink | null; older: PostLink | null; className: string }) {
  const link = (post: PostLink | null) => post && { href: `/writing/${post.slug}`, title: post.title };
  return <NewerOlderBar newer={link(newer)} older={link(older)} label="More writing" className={className} />;
}
