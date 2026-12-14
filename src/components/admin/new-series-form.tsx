"use client";

import { useActionState, useState } from "react";
import { createEmptySeries } from "@/app/admin/series/actions";

/**
 * "New series" button that opens a small form: name, and story or collection.
 * Makes an empty series and opens its page, where art and writing are added.
 */
export function NewSeriesForm({ kind = "collection" }: { kind?: "story" | "collection" }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createEmptySeries, {});
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary">
        New series
      </button>
    );
  }
  return (
    <form action={action} className="flex w-full flex-col gap-3 rounded border border-neutral-200 p-4">
      <label className="flex flex-col gap-1 text-sm">
        Series name
        <input name="title" required autoFocus className="field" />
      </label>
      <fieldset className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <legend className="sr-only">Kind of series</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" value="story" defaultChecked={kind === "story"} />
          Ordered story (numbered parts, read in order)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" value="collection" defaultChecked={kind === "collection"} />
          Collection
        </label>
      </fieldset>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="btn">
          {pending ? "Creating…" : "Create series"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-neutral-500 hover:text-neutral-900">
          Cancel
        </button>
      </div>
    </form>
  );
}
