"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { titleFromFileName, uploadImageSet } from "@/lib/images/upload";
import { NEW_SERIES } from "@/lib/series";
import { discardUpload } from "../../media-actions";
import { createArtwork, createSeries } from "../actions";

type Series = { id: string; title: string };
type Status = "ready" | "working" | "done" | "error";
type Item = {
  key: string;
  file: File;
  preview: string;
  title: string;
  description: string;
  status: Status;
  error?: string;
};

export function UploadForm({ series: initialSeries, presetSeriesId = "" }: { series: Series[]; presetSeriesId?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [category, setCategory] = useState<"sketch" | "finished">("finished");
  const [seriesList, setSeriesList] = useState(initialSeries);
  const [seriesId, setSeriesId] = useState(presetSeriesId);
  const [newSeries, setNewSeries] = useState("");
  const [madeOn, setMadeOn] = useState("");
  const [published, setPublished] = useState(true);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Free the preview images when the page closes.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const added = Array.from(files)
      .filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name))
      .map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        preview: URL.createObjectURL(file),
        title: titleFromFileName(file.name),
        description: "",
        status: "ready" as Status,
      }));
    setItems((prev) => [...prev.filter((i) => i.status !== "done"), ...added]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const update = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const remove = (key: string) =>
    setItems((prev) => {
      const item = prev.find((i) => i.key === key);
      if (item) URL.revokeObjectURL(item.preview);
      return prev.filter((i) => i.key !== key);
    });

  const upload = async () => {
    setFormError("");
    setBusy(true);
    try {
      let targetSeries = seriesId;
      if (seriesId === NEW_SERIES) {
        const created = await createSeries(newSeries);
        if (!created.id) {
          setFormError(created.error ?? "Couldn't create the series.");
          return;
        }
        setSeriesList((prev) => [...prev, { id: created.id!, title: created.title! }]);
        setSeriesId(created.id);
        setNewSeries("");
        targetSeries = created.id;
      }

      // One at a time keeps memory low on phones.
      for (const item of itemsRef.current.filter((i) => i.status === "ready" || i.status === "error")) {
        update(item.key, { status: "working", error: undefined });
        try {
          const uploaded = await uploadImageSet(item.file, "art");
          const result = await createArtwork({
            title: item.title,
            category,
            seriesId: targetSeries || null,
            description: item.description,
            madeOn: madeOn || null,
            published,
            ...uploaded,
          });
          if (result.error) {
            await discardUpload([uploaded.imagePath, uploaded.thumbPath], "art");
            throw new Error(result.error);
          }
          update(item.key, { status: "done" });
        } catch (e) {
          update(item.key, { status: "error", error: e instanceof Error ? e.message : "Upload failed." });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const pending = items.filter((i) => i.status === "ready" || i.status === "error").length;
  const done = items.filter((i) => i.status === "done").length;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => addFiles(e.target.files)}
          className="hidden"
          id="art-files"
        />
        <label htmlFor="art-files" className="btn inline-block cursor-pointer">
          {items.length ? "Add more pictures" : "Choose pictures"}
        </label>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.key} className="flex items-start gap-4">
              <img src={item.preview} alt="" className="h-20 w-20 shrink-0 rounded object-cover bg-neutral-100" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <input
                  value={item.title}
                  onChange={(e) => update(item.key, { title: e.target.value })}
                  disabled={item.status === "working" || item.status === "done"}
                  placeholder="Title (optional)"
                  aria-label="Title"
                  className="field w-full"
                />
                <textarea
                  value={item.description}
                  onChange={(e) => update(item.key, { description: e.target.value })}
                  disabled={item.status === "working" || item.status === "done"}
                  placeholder="Description (optional)"
                  aria-label="Description"
                  rows={2}
                  className="field w-full text-sm"
                />
                <span className="text-xs text-neutral-500">
                  {item.status === "working" && "Uploading…"}
                  {item.status === "done" && <span className="text-green-700">Uploaded</span>}
                  {item.status === "error" && <span className="text-red-700">{item.error}</span>}
                </span>
              </div>
              {(item.status === "ready" || item.status === "error") && !busy && (
                <button type="button" onClick={() => remove(item.key)} className="text-sm text-neutral-500" aria-label="Remove">
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {pending > 0 && (
        <fieldset disabled={busy} className="flex flex-col gap-5 border-t border-neutral-200 pt-6">
          <legend className="sr-only">Settings for these pictures</legend>
          <div className="flex gap-6 text-sm">
            {(["finished", "sketch"] as const).map((c) => (
              <label key={c} className="flex items-center gap-2">
                <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
                {c === "finished" ? "Finished piece" : "Sketch"}
              </label>
            ))}
          </div>

          <label className="flex flex-col gap-1 text-sm">
            Series (optional)
            <select value={seriesId} onChange={(e) => setSeriesId(e.target.value)} className="field">
              <option value="">None</option>
              {seriesList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
              <option value={NEW_SERIES}>+ New series…</option>
            </select>
          </label>
          {seriesId === NEW_SERIES && (
            <input
              value={newSeries}
              onChange={(e) => setNewSeries(e.target.value)}
              placeholder="New series name"
              aria-label="New series name"
              className="field"
            />
          )}

          <label className="flex flex-col gap-1 text-sm">
            Date made (optional)
            <input type="date" value={madeOn} onChange={(e) => setMadeOn(e.target.value)} className="field" />
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
            Publish right away (uncheck to save as drafts)
          </label>

          {formError && <p className="text-sm text-red-700">{formError}</p>}
          <button type="button" onClick={upload} className="btn self-start">
            {busy ? "Uploading…" : `Upload ${pending} picture${pending === 1 ? "" : "s"}`}
          </button>
        </fieldset>
      )}

      {done > 0 && !busy && pending === 0 && (
        <p className="text-sm">
          {done} uploaded.{" "}
          {seriesId && seriesId !== NEW_SERIES ? (
            <Link href={`/admin/series/${seriesId}`} className="underline">Go to the series</Link>
          ) : (
            <Link href="/admin/art" className="underline">See all art</Link>
          )}
        </p>
      )}
    </div>
  );
}
