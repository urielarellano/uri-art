import { Fragment } from "react";
import Link from "next/link";
import { ArtGrid } from "@/components/art/art-grid";
import { ArtViewer } from "@/components/art/art-viewer";
import { getAllArt, getArtPage, toViewerItems, type ArtItem } from "@/lib/art";
import { CurrentNoteBlock } from "@/components/current-note";
import { EmailSignup } from "@/components/email-signup";
import { getDailyHighlight, type Highlight } from "@/lib/highlight";
import { earlierEntries, getCurrentNote, getHomeSections, getNowEntries } from "@/lib/home";
import type { HomeSectionId } from "@/lib/home-sections";
import { formatPostDate, getPostPage, type PostSummary } from "@/lib/posts";
import { mediaUrl } from "@/lib/supabase/env";
import { getSignupSettings } from "@/lib/subscribers";

/** The sections show in the order, and only those turned on, set in admin Home. */
export default async function Home() {
  const sections = await getHomeSections();
  const on = (id: HomeSectionId) => sections.some((s) => s.id === id && s.on);
  // Only what the visible sections need.
  const [note, nowLog, highlight, art, allArt, writing, signup] = await Promise.all([
    on("current") ? getCurrentNote() : null,
    on("current") ? getNowEntries() : [],
    on("highlight") ? getDailyHighlight() : null,
    getArtPage("finished", 1),
    getAllArt(),
    getPostPage(1),
    on("signup") ? getSignupSettings() : null,
  ]);
  const hasNote = note && (note.title || note.body || note.image_path);

  const render: Record<HomeSectionId, () => React.ReactNode> = {
    current: () => hasNote && <CurrentNoteBlock note={note} earlier={earlierEntries(note, nowLog).length > 0} />,
    highlight: () => highlight && <DailyHighlight item={highlight} />,
    art: () => <RecentArt items={art.items} allArt={allArt} />,
    writing: () => <RecentWriting posts={writing.posts} />,
    signup: () => signup && <EmailSignup settings={signup} />,
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-6 py-12">
      {sections.filter((s) => s.on).map((s) => (
        <Fragment key={s.id}>{render[s.id]()}</Fragment>
      ))}
    </main>
  );
}

function RecentArt({ items, allArt }: { items: ArtItem[]; allArt: ArtItem[] }) {
  return (
    <section>
      <SectionHeading title="Recent art" href="/art" />
      <ArtViewer items={toViewerItems(allArt)}>
        <ArtGrid items={items.slice(0, 8)} />
      </ArtViewer>
    </section>
  );
}

function RecentWriting({ posts }: { posts: PostSummary[] }) {
  return (
    <section className="max-w-2xl">
      <SectionHeading title="Recent writing" href="/writing" />
      {posts.length ? (
        <ul className="flex flex-col gap-5">
          {posts.slice(0, 3).map((post) => (
            <li key={post.id}>
              <Link href={`/writing/${post.slug}`} className="group flex items-center gap-4">
                {post.thumb_path ? (
                  <img
                    src={mediaUrl(post.thumb_path)}
                    alt=""
                    loading="lazy"
                    className="h-16 w-16 shrink-0 bg-neutral-100 object-cover transition-opacity group-hover:opacity-85"
                  />
                ) : (
                  // Same size as a thumbnail, so all the titles line up.
                  <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center bg-neutral-100 text-neutral-400">
                    <svg viewBox="0 0 16 16" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5L9.5 1.5ZM9.5 1.5V5H13M5.5 8h5M5.5 11h5" />
                    </svg>
                  </span>
                )}
                <span className="min-w-0">
                  <span className="group-hover:underline group-hover:underline-offset-4">{post.title}</span>
                  {post.published_at && (
                    <span className="ml-3 text-sm text-neutral-500">{formatPostDate(post.published_at)}</span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-neutral-500">Nothing here yet.</p>
      )}
    </section>
  );
}

function DailyHighlight({ item }: { item: Highlight }) {
  return (
    <section>
      <SectionHeading title="Today's highlight" />
      {item.kind === "art" ? (
        <Link href={`/art/${item.slug}`} className="group grid items-center gap-6 md:grid-cols-2 md:gap-12">
          <img
            src={mediaUrl(item.image_path)}
            alt={item.title}
            width={item.image_width ?? undefined}
            height={item.image_height ?? undefined}
            loading="lazy"
            className="mx-auto block h-auto max-h-[50svh] w-auto max-w-full bg-neutral-100 transition-opacity group-hover:opacity-90 md:max-h-[60svh]"
          />
          <span className="max-w-xl">
            <span className="block text-xl group-hover:underline group-hover:underline-offset-4">{item.title}</span>
            {item.description && <span className="mt-2 line-clamp-3 block text-neutral-600">{item.description}</span>}
            <span className="mt-4 block text-sm text-neutral-500">See the piece →</span>
          </span>
        </Link>
      ) : (
        <Link href={`/writing/${item.slug}`} className="group flex max-w-2xl items-start gap-5">
          {item.thumb_path && (
            <img
              src={mediaUrl(item.thumb_path)}
              alt=""
              loading="lazy"
              className="h-24 w-24 shrink-0 bg-neutral-100 object-cover transition-opacity group-hover:opacity-85 sm:h-32 sm:w-32"
            />
          )}
          <span className="min-w-0">
            <span className="block text-xl group-hover:underline group-hover:underline-offset-4">{item.title}</span>
            {item.excerpt && <span className="mt-2 line-clamp-3 block text-neutral-600">{item.excerpt}</span>}
            <span className="mt-4 block text-sm text-neutral-500">Read →</span>
          </span>
        </Link>
      )}
    </section>
  );
}

function SectionHeading({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-6 flex items-baseline justify-between gap-4">
      <h2 className="text-xl">{title}</h2>
      {href && (
        <Link href={href} className="text-sm text-neutral-500 hover:text-neutral-900">
          See all →
        </Link>
      )}
    </div>
  );
}
