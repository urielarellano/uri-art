import Link from "next/link";
import { ArtGrid } from "@/components/art/art-grid";
import { ArtViewer } from "@/components/art/art-viewer";
import { getAllArt, getArtPage, toViewerItems } from "@/lib/art";
import { getCurrentNote, type CurrentNote } from "@/lib/home";
import { formatPostDate, getPostPage } from "@/lib/posts";
import { mediaUrl } from "@/lib/supabase/env";

export default async function Home() {
  const [note, art, allArt, writing] = await Promise.all([
    getCurrentNote(),
    getArtPage("finished", 1),
    getAllArt(),
    getPostPage(1),
  ]);
  const hasNote = note && (note.title || note.body || note.image_path);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-6 py-12">
      {hasNote && <Current note={note} />}

      <section>
        <SectionHeading title="Recent art" href="/art" />
        <ArtViewer items={toViewerItems(allArt)}>
          <ArtGrid items={art.items.slice(0, 8)} />
        </ArtViewer>
      </section>

      <section className="max-w-2xl">
        <SectionHeading title="Recent writing" href="/writing" />
        {writing.posts.length ? (
          <ul className="flex flex-col gap-5">
            {writing.posts.slice(0, 3).map((post) => (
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
    </main>
  );
}

function Current({ note }: { note: CurrentNote }) {
  return (
    <section className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
      {note.image_path && (
        <img
          src={mediaUrl(note.image_path)}
          alt=""
          width={note.image_width ?? undefined}
          height={note.image_height ?? undefined}
          className="h-auto max-h-[70vh] w-full bg-neutral-100 object-contain"
        />
      )}
      <div className={note.image_path ? "" : "md:col-span-2 max-w-2xl"}>
        {note.title && <h1 className="text-sm uppercase tracking-widest text-neutral-500">{note.title}</h1>}
        {note.body && <p className="mt-3 whitespace-pre-line text-xl leading-relaxed sm:text-2xl">{note.body}</p>}
        {note.post && (
          <Link href={`/writing/${note.post.slug}`} className="mt-6 inline-block text-sm underline underline-offset-4">
            Read more →
          </Link>
        )}
      </div>
    </section>
  );
}

function SectionHeading({ title, href }: { title: string; href: string }) {
  return (
    <div className="mb-6 flex items-baseline justify-between gap-4">
      <h2 className="text-xl">{title}</h2>
      <Link href={href} className="text-sm text-neutral-500 hover:text-neutral-900">
        See all →
      </Link>
    </div>
  );
}
