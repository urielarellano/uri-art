"use client";

import { useActionState } from "react";
import { updateSeries, type ActionState } from "../../art/actions";

type Props = {
  series: { id: string; title: string; slug: string; description: string | null; published: boolean };
};

export function SeriesForm({ series }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateSeries, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={series.id} />
      <label className="flex flex-col gap-1 text-sm">
        Name
        <input name="title" defaultValue={series.title} required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Description (optional)
        <textarea name="description" defaultValue={series.description ?? ""} rows={4} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        URL name
        <input name="slug" defaultValue={series.slug} className="field" />
        <span className="text-xs text-neutral-500">The series lives at /art/series/{series.slug}</span>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={series.published} />
        Published (unchecked hides the series page; its pieces still show in Finished/Sketches)
      </label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.message && <p className="text-sm text-green-700">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
