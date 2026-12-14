"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { NEW_SERIES } from "@/lib/series";
import { setPostSeries } from "../../series/actions";

type Series = { id: string; title: string };

/** Which series this post is in. Saves right away, like the thumbnail. */
export function PostSeriesField({ postId, currentId, series }: { postId: string; currentId: string | null; series: Series[] }) {
  const [list, setList] = useState(series);
  const [saved, setSaved] = useState(currentId ?? "");
  const [choice, setChoice] = useState(currentId ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [status, setStatus] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();

  const save = (input: Parameters<typeof setPostSeries>[1]) =>
    startTransition(async () => {
      const result = await setPostSeries(postId, input);
      if (result.error) {
        setChoice(saved);
        setStatus({ error: result.error });
        return;
      }
      const id = result.series?.id ?? ("seriesId" in input ? (input.seriesId ?? "") : "");
      if (result.series) setList((prev) => [...prev, result.series!].sort((a, b) => a.title.localeCompare(b.title)));
      setSaved(id);
      setChoice(id);
      setNewTitle("");
      setStatus({ message: "Saved." });
    });

  const change = (value: string) => {
    setChoice(value);
    setStatus({});
    if (value !== NEW_SERIES) save({ seriesId: value || null });
  };

  return (
    <section className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        Series
        <select value={choice} onChange={(e) => change(e.target.value)} disabled={pending} className="field">
          <option value="">None</option>
          {list.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
          <option value={NEW_SERIES}>+ New series…</option>
        </select>
      </label>
      {choice === NEW_SERIES && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ newTitle });
          }}
          className="flex gap-2"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            required
            autoFocus
            placeholder="New series name"
            aria-label="New series name"
            className="field min-w-0 flex-1"
          />
          <button type="submit" disabled={pending} className="btn">Create</button>
        </form>
      )}
      <p className="text-xs text-neutral-500">
        {pending ? "Saving…" : status.error ? <span className="text-red-700">{status.error}</span> : status.message}{" "}
        {saved && !pending && (
          <Link href={`/admin/series/${saved}`} className="underline">Order it in the series</Link>
        )}
        {!saved && !pending && !status.message && "Saves right away. A new series made here is an ordered story."}
      </p>
    </section>
  );
}
