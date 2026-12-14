"use client";

import { useRef, useState } from "react";
import { LibraryPicker } from "@/components/admin/library-picker";
import { SaveForm } from "@/components/admin/save-form";
import type { PickItem } from "@/lib/library";
import { setTyped } from "@/lib/set-typed";
import { mediaUrl } from "@/lib/supabase/env";
import { saveCurrent } from "./actions";

type Props = {
  note: { title: string; body: string; link_label: string };
  /** What it links to now: "post:<id>", "art:<id>", "series:<id>", or "". */
  link: string;
  /** Every artwork, post and series, for the picker. */
  options: PickItem[];
};

const KIND_LABEL = { post: "Writing", art: "Art", series: "Series" } as const;
/** Keep in step with getCurrentNote in lib/home.ts. */
const DEFAULT_LINK_TEXT = { post: "Read more", art: "See the piece", series: "See the series" } as const;

export function CurrentForm({ note, link: savedLink, options }: Props) {
  const linkRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState(savedLink);
  const [picking, setPicking] = useState(false);
  const linked = options.find((o) => `${o.kind}:${o.id}` === link);

  const choose = (value: string) => {
    setLink(value);
    setTyped(linkRef.current, value); // so the form shows "Changes unsaved"
  };

  return (
    <SaveForm action={saveCurrent}>
      <label className="flex flex-col gap-1 text-sm">
        Heading (optional)
        <input name="title" defaultValue={note.title} placeholder="e.g. Currently" className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        What you&apos;re up to
        <textarea name="body" defaultValue={note.body} rows={5} className="field" />
      </label>

      <div className="flex flex-col gap-2 text-sm">
        <span>Link (optional): writing, art or a series</span>
        {/* Holds the choice for the form; a text field (not hidden) so changes are noticed. */}
        <input ref={linkRef} name="link" defaultValue={savedLink} readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
        {linked ? (
          <div className="flex items-center gap-3">
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded bg-neutral-100">
              {linked.thumb_path && <img src={mediaUrl(linked.thumb_path)} alt="" className="h-full w-full object-cover" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{linked.title || "Untitled"}</span>
              <span className="block text-xs text-neutral-500">{KIND_LABEL[linked.kind]}</span>
              {!linked.published && <span className="block text-xs text-amber-700">Not published: the link is hidden until it is</span>}
            </span>
            <button type="button" onClick={() => setPicking(true)} className="btn-secondary">Change</button>
            <button type="button" onClick={() => choose("")} className="text-neutral-500 hover:text-red-700">Remove</button>
          </div>
        ) : (
          <button type="button" onClick={() => setPicking(true)} className="btn-secondary self-start">Choose a link</button>
        )}
      </div>

      {linked && (
        <label className="flex flex-col gap-1 text-sm">
          Link text (optional)
          <input name="link_label" defaultValue={note.link_label} placeholder={DEFAULT_LINK_TEXT[linked.kind]} maxLength={80} className="field" />
          <span className="text-xs text-neutral-500">Shown with an arrow after it. Leave empty for &ldquo;{DEFAULT_LINK_TEXT[linked.kind]}&rdquo;.</span>
        </label>
      )}

      {picking && (
        <LibraryPicker
          title="Link to writing, art or a series"
          items={options}
          single
          onPick={([item]) => {
            setPicking(false);
            if (item) choose(`${item.kind}:${item.id}`);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </SaveForm>
  );
}
