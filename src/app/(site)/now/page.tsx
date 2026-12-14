import type { Metadata } from "next";
import Link from "next/link";
import { CurrentNoteBlock } from "@/components/current-note";
import { earlierEntries, getCurrentNote, getNowEntries, type NowEntry } from "@/lib/home";
import { formatPostDate } from "@/lib/posts";
import { mediaUrl } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Now" };

/** What I'm on now, then the earlier "current things" kept in the Now log. */
export default async function NowPage() {
  const [note, log] = await Promise.all([getCurrentNote(), getNowEntries()]);
  const entries = earlierEntries(note, log);
  const hasNote = note && (note.title || note.body || note.image_path);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 py-12">
      {hasNote && <CurrentNoteBlock note={note} />}
      <section className="max-w-2xl">
        <h2 className="mb-8 text-xl">Earlier</h2>
        {entries.length ? (
          <ol className="flex flex-col gap-12">
            {entries.map((entry) => (
              <li key={entry.id}>
                <Entry entry={entry} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-neutral-500">Nothing here yet.</p>
        )}
      </section>
    </main>
  );
}

function Entry({ entry }: { entry: NowEntry }) {
  return (
    <article className="flex flex-col gap-3">
      <time dateTime={entry.created_at} className="text-sm text-neutral-500">
        {formatPostDate(entry.created_at)}
      </time>
      {entry.image_path && (
        <img
          src={mediaUrl(entry.image_path)}
          alt=""
          width={entry.image_width ?? undefined}
          height={entry.image_height ?? undefined}
          loading="lazy"
          className="block h-auto max-h-80 w-auto max-w-full bg-neutral-100"
        />
      )}
      {entry.title && <h3 className="text-sm uppercase tracking-widest text-neutral-500">{entry.title}</h3>}
      {entry.body && <p className="whitespace-pre-line text-lg leading-relaxed">{entry.body}</p>}
      {entry.link && (
        <Link href={entry.link.href} className="text-sm underline underline-offset-4">
          {entry.link.label} →
        </Link>
      )}
    </article>
  );
}
