"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { LibraryPicker } from "@/components/admin/library-picker";
import type { LibraryItem } from "@/lib/library";
import { addToSeries } from "../actions";

/** "Upload new art" and a picker for art and posts that are already on the site. */
export function AddToSeries({ seriesId, options }: { seriesId: string; options: LibraryItem[] }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const add = (picked: LibraryItem[]) => {
    setOpen(false);
    startTransition(async () => {
      setError("");
      const result = await addToSeries(seriesId, picked.map(({ kind, id }) => ({ kind, id }))).catch(() => ({
        error: "Couldn't add. Check your connection and try again.",
      }));
      if (result.error) setError(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <Link href={`/admin/art/new?series=${seriesId}`} className="btn">Upload new art</Link>
        <button type="button" disabled={pending} onClick={() => setOpen(true)} className="btn-secondary">
          {pending ? "Adding…" : "Add existing art or post"}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {open && (
        <LibraryPicker
          title="Add to this series"
          action="Add to series"
          items={options}
          note={(picked) => {
            const moving = picked.filter((p) => p.series).length;
            return moving > 0 && `${moving} of these will move here from the series ${moving === 1 ? "it's" : "they're"} in now.`;
          }}
          onPick={add}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
