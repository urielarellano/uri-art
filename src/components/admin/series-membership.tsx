"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { addItemToSeries, removeFromSeries, type SeriesItemRef } from "@/app/admin/series/actions";
import { NEW_SERIES } from "@/lib/series";

type Series = { id: string; title: string };

/**
 * The series an artwork or post is in: each with × to take it out, and a picker
 * to add it to another (or a new one). Saves right away, like the thumbnail.
 * Its page on the site shows the first one here (the one it joined first).
 */
export function SeriesMembership({ item, current, series }: { item: SeriesItemRef; current: Series[]; series: Series[] }) {
  const [all, setAll] = useState(series);
  const [inSeries, setInSeries] = useState(current);
  const [choice, setChoice] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [status, setStatus] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();
  const addable = all.filter((s) => !inSeries.some((c) => c.id === s.id));
  const newKind = item.kind === "post" ? "an ordered story" : "a collection";

  const add = (input: { seriesId: string } | { newTitle: string }) =>
    startTransition(async () => {
      const result = await addItemToSeries(item, input).catch(() => ({ error: "Couldn't save. Check your connection and try again.", series: undefined }));
      if (result.error) return setStatus({ error: result.error });
      const added = result.series ?? all.find((s) => "seriesId" in input && s.id === input.seriesId);
      if (result.series) setAll((prev) => [...prev, result.series!].sort((a, b) => a.title.localeCompare(b.title)));
      if (added) setInSeries((prev) => [...prev, added]);
      setChoice("");
      setNewTitle("");
      setStatus({ message: "Added." });
    });

  const remove = (s: Series) =>
    startTransition(async () => {
      const result = await removeFromSeries(s.id, item).catch(() => ({ error: "Couldn't save. Check your connection and try again." }));
      if (result.error) return setStatus({ error: result.error });
      setInSeries((prev) => prev.filter((c) => c.id !== s.id));
      setStatus({ message: `Taken out of ${s.title}.` });
    });

  return (
    <section className="flex flex-col gap-2 text-sm">
      <h2>Series</h2>
      {inSeries.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {inSeries.map((s) => (
            <li key={s.id} className="flex items-center gap-1 rounded border border-neutral-300 py-1 pr-1 pl-2.5">
              <Link href={`/admin/series/${s.id}`} className="hover:underline" title="Open the series (to order it)">
                {s.title}
              </Link>
              <button
                type="button"
                onClick={() => remove(s)}
                disabled={pending}
                aria-label={`Take out of ${s.title}`}
                title={`Take out of ${s.title}`}
                className="rounded px-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-neutral-500">Not in a series.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <select
          value={choice}
          disabled={pending}
          onChange={(e) => {
            const value = e.target.value;
            setChoice(value);
            setStatus({});
            if (value && value !== NEW_SERIES) add({ seriesId: value });
          }}
          aria-label="Add to series"
          className="field"
        >
          <option value="">Add to series…</option>
          {addable.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
          <option value={NEW_SERIES}>+ New series…</option>
        </select>
        {choice === NEW_SERIES && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add({ newTitle });
            }}
            className="flex min-w-0 flex-1 gap-2"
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
      </div>
      <p className="text-xs text-neutral-500">
        {pending ? "Saving…" : status.error ? <span className="text-red-700">{status.error}</span> : status.message}{" "}
        {!pending && !status.error && `Saves right away. Its page shows the first series here (the one it joined first). A new series made here is ${newKind}.`}
      </p>
    </section>
  );
}
