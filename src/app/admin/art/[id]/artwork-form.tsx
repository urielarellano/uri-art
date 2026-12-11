"use client";

import { useActionState } from "react";
import { updateArtwork, type ActionState } from "../actions";

type Props = {
  art: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    category: string;
    series_id: string | null;
    made_on: string | null;
    published: boolean;
  };
  series: { id: string; title: string }[];
};

export function ArtworkForm({ art, series }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateArtwork, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={art.id} />
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input name="title" defaultValue={art.title} className="field" />
      </label>
      <div className="flex gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name="category" value="finished" defaultChecked={art.category === "finished"} />
          Finished piece
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="category" value="sketch" defaultChecked={art.category === "sketch"} />
          Sketch
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Series
        <select name="series_id" defaultValue={art.series_id ?? ""} className="field">
          <option value="">None</option>
          {series.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Description (optional)
        <textarea name="description" defaultValue={art.description ?? ""} rows={4} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Date made (optional)
        <input type="date" name="made_on" defaultValue={art.made_on ?? ""} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        URL name
        <input name="slug" defaultValue={art.slug} className="field" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={art.published} />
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
