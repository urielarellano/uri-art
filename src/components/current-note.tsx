import Link from "next/link";
import type { CurrentNote } from "@/lib/home";
import { mediaUrl } from "@/lib/supabase/env";

/** The "current thing", as on the home page and at the top of /now. */
export function CurrentNoteBlock({ note, earlier }: { note: CurrentNote; earlier?: boolean }) {
  return (
    <section className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
      {note.image_path && (
        <img
          src={mediaUrl(note.image_path)}
          alt=""
          width={note.image_width ?? undefined}
          height={note.image_height ?? undefined}
          // At most half the screen's height on phones, where the text sits below it,
          // so the text always shows; side by side on wider screens, so it can be taller.
          className="mx-auto block h-auto max-h-[50svh] w-auto max-w-full bg-neutral-100 md:max-h-[70svh]"
        />
      )}
      <div className={note.image_path ? "" : "md:col-span-2 max-w-2xl"}>
        {note.title && <h1 className="text-sm uppercase tracking-widest text-neutral-500">{note.title}</h1>}
        {note.body && <p className="mt-3 whitespace-pre-line text-xl leading-relaxed sm:text-2xl">{note.body}</p>}
        {(note.link || earlier) && (
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {note.link && (
              <Link href={note.link.href} className="underline underline-offset-4">
                {note.link.label} →
              </Link>
            )}
            {/* Only when the Now log has entries. */}
            {earlier && (
              <Link href="/now" className="text-neutral-500 hover:text-neutral-900">
                Earlier updates →
              </Link>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
