"use client";

import { useState, useTransition } from "react";
import type { ImageFolder } from "@/lib/images/paths";
import type { UploadedImage } from "@/lib/images/upload";
import type { LibraryItem } from "@/lib/library";
import { mediaUrl } from "@/lib/supabase/env";
import { ImageField } from "./image-field";
import { LibraryPicker } from "./library-picker";

type Props = {
  help: string;
  currentPath: string | null;
  /** Where uploads go. */
  folder: ImageFolder;
  /** Art and posts whose picture can be used. */
  options: LibraryItem[];
  /** Server actions, already bound to the series or post. */
  upload: (image: UploadedImage) => Promise<{ error?: string }>;
  pick: (from: Pick<LibraryItem, "kind" | "id">) => Promise<{ error?: string }>;
  remove: () => Promise<void>;
};

/** Thumbnail of a series or post: upload one, or use the picture of an artwork or post. Saves right away. */
export function ThumbnailField({ help, currentPath, folder, options, upload, pick, remove }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const onPick = ([{ kind, id }]: LibraryItem[]) => {
    setOpen(false);
    startTransition(async () => {
      setError("");
      const result = await pick({ kind, id }).catch(() => ({
        error: "Couldn't save. Check your connection and try again.",
      }));
      if (result.error) setError(result.error);
    });
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm">Thumbnail (optional)</h2>
      <p className="text-sm text-neutral-500">{help}</p>
      <ImageField folder={folder} currentUrl={currentPath ? mediaUrl(currentPath) : null} save={upload} remove={remove} />
      <button type="button" disabled={pending} onClick={() => setOpen(true)} className="btn-secondary self-start">
        {pending ? "Saving…" : "Use a picture from my art or writing"}
      </button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {open && (
        <LibraryPicker title="Pick a thumbnail" single items={options} onPick={onPick} onClose={() => setOpen(false)} />
      )}
    </section>
  );
}
