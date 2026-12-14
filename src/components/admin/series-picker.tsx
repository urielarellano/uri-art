"use client";

import { useState } from "react";
import { NEW_SERIES } from "@/lib/series";

/**
 * "Series (optional)" select with a "+ New series…" choice, for plain forms.
 * Sends `series_id` (empty for none, or NEW_SERIES) and `new_series`; the
 * server reads them with seriesFromForm.
 */
export function SeriesPicker({ series, help }: { series: { id: string; title: string }[]; help?: string }) {
  const [choice, setChoice] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        Series (optional)
        <select name="series_id" value={choice} onChange={(e) => setChoice(e.target.value)} className="field">
          <option value="">None</option>
          {series.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
          <option value={NEW_SERIES}>+ New series…</option>
        </select>
      </label>
      {choice === NEW_SERIES && (
        <input name="new_series" required placeholder="New series name" aria-label="New series name" className="field" />
      )}
      {help && <p className="text-xs text-neutral-500">{help}</p>}
    </div>
  );
}
