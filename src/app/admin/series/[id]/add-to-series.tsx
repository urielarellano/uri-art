"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { mediaUrl } from "@/lib/supabase/env";
import { addToSeries } from "../actions";

export type AddOption = {
  kind: "art" | "post";
  id: string;
  title: string;
  thumb_path: string | null;
  published: boolean;
  /** The series it's in now, if any. Adding it here moves it. */
  currentSeries: string | null;
};

/** "Upload new art" and a picker for art and posts that are already on the site. */
export function AddToSeries({ seriesId, options }: { seriesId: string; options: AddOption[] }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const query = search.trim().toLowerCase();
  const shown = options.filter((o) => (o.title || "Untitled").toLowerCase().includes(query));
  const chosen = options.filter((o) => picked.includes(o.id));

  const add = () =>
    startTransition(async () => {
      setError("");
      const result = await addToSeries(seriesId, chosen.map(({ kind, id }) => ({ kind, id }))).catch(() => ({
        error: "Couldn't add. Check your connection and try again.",
      }));
      if (result.error) return setError(result.error);
      setPicked([]);
      setSearch("");
      setOpen(false);
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <Link href={`/admin/art/new?series=${seriesId}`} className="btn">Upload new art</Link>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="btn-secondary">
          {open ? "Cancel" : "Add existing art or post"}
        </button>
      </div>

      {open && (
        <div className="flex flex-col gap-4 rounded border border-neutral-200 p-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title"
            aria-label="Search by title"
            className="field"
          />
          {shown.length ? (
            <ul className="max-h-96 divide-y divide-neutral-200 overflow-y-auto">
              {shown.map((o) => (
                <li key={o.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-2 hover:bg-neutral-50">
                    <input
                      type="checkbox"
                      checked={picked.includes(o.id)}
                      onChange={(e) =>
                        setPicked(e.target.checked ? [...picked, o.id] : picked.filter((id) => id !== o.id))
                      }
                    />
                    <span className="h-10 w-10 shrink-0 overflow-hidden rounded bg-neutral-100">
                      {o.thumb_path && (
                        <img src={mediaUrl(o.thumb_path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{o.title || "Untitled"}</span>
                      <span className="block text-xs text-neutral-500">
                        {[
                          o.kind === "art" ? "Art" : "Post",
                          !o.published && "Draft",
                          o.currentSeries && `Will move from “${o.currentSeries}”`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral-500">{query ? "No matches." : "Everything is already in this series."}</p>
          )}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="button" onClick={add} disabled={pending || !chosen.length} className="btn self-start">
            {pending ? "Adding…" : `Add${chosen.length ? ` ${chosen.length}` : ""} to series`}
          </button>
        </div>
      )}
    </div>
  );
}
