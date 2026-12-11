"use client";

import { useActionState } from "react";
import { savePost, type ActionState } from "../actions";

type Props = {
  post: {
    id: string;
    title: string;
    slug: string;
    excerpt: string | null;
    published: boolean;
    image_position: string;
  };
};

export function PostSettingsForm({ post }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(savePost, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={post.id} />
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input name="title" defaultValue={post.title} required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        URL name
        <input name="slug" defaultValue={post.slug} className="field" />
        <span className="text-xs text-neutral-500">The post will live at /writing/{post.slug}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Short summary (optional, shown in the post list)
        <textarea name="excerpt" defaultValue={post.excerpt ?? ""} rows={2} className="field" />
      </label>
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="mb-1">Thumbnail on the post page</legend>
        <div className="flex gap-6">
          <label className="flex items-center gap-2">
            <input type="radio" name="image_position" value="above" defaultChecked={post.image_position !== "below"} />
            Above the title
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="image_position" value="below" defaultChecked={post.image_position === "below"} />
            Below the title
          </label>
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={post.published} />
        Published
      </label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.message && <p className="text-sm text-green-700">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
