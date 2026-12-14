"use client";

import { useActionState } from "react";
import { SeriesPicker } from "@/components/admin/series-picker";
import { createPost } from "../posts/editor-actions";

type Series = { id: string; title: string }[];

export function NewPostForm({ series }: { series: Series }) {
  const [state, action, pending] = useActionState(createPost, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <SeriesPicker series={series} help={NEW_SERIES_HELP} />
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? "Starting…" : "Start a post"}
      </button>
    </form>
  );
}

export const NEW_SERIES_HELP =
  "A post added to an ordered story becomes its last part. A new series made here is an ordered story; change that on the series page.";
