"use client";

import { useActionState } from "react";
import { saveCurrent, type ActionState } from "./actions";

type Props = {
  note: { title: string; body: string; post_id: string | null };
  posts: { id: string; title: string; published: boolean }[];
};

export function CurrentForm({ note, posts }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCurrent, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Heading (optional)
        <input name="title" defaultValue={note.title} placeholder="e.g. Currently" className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        What you&apos;re up to
        <textarea name="body" defaultValue={note.body} rows={5} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Link to a post (optional, adds &ldquo;Read more&rdquo;)
        <select name="post_id" defaultValue={note.post_id ?? ""} className="field">
          <option value="">No link</option>
          {posts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
              {p.published ? "" : " (draft: link hidden until published)"}
            </option>
          ))}
        </select>
      </label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.message && <p className="text-sm text-green-700">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
