"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { discardUpload } from "@/app/admin/media-actions";
import type { ImageFolder } from "@/lib/images/paths";
import { IMAGE_ACCEPT, readableImage } from "@/lib/images/heic";
import { uploadImageSet, uploadLinkPreview, type UploadedImage } from "@/lib/images/upload";

type Props = {
  folder: ImageFolder;
  /** URL of the current image, if there is one. */
  currentUrl: string | null;
  /** Server action that saves the uploaded image (already bound to the item). */
  save: (image: UploadedImage) => Promise<{ error?: string }>;
  /** Server action that removes the image (already bound to the item). */
  remove: () => Promise<void>;
  /** "link-preview": cropped to 1200×630 (see uploadLinkPreview), shown in a wide box. */
  kind?: "image" | "link-preview";
};

/** Pick one image, resize and upload it in the browser, then save it. */
export function ImageField({ folder, currentUrl, save, remove, kind = "image" }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "uploading">("idle");
  const [error, setError] = useState("");
  const [removing, startRemove] = useTransition();

  const onPick = async (picked: File | undefined) => {
    if (!picked) return;
    setError("");
    setStatus("uploading");
    try {
      const file = await readableImage(picked);
      const uploaded = kind === "link-preview" ? await uploadLinkPreview(file) : await uploadImageSet(file, folder);
      const result = await save(uploaded);
      if (result.error) {
        await discardUpload([uploaded.imagePath, uploaded.thumbPath], folder);
        throw new Error(result.error);
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setStatus("idle");
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const busy = status === "uploading" || removing;
  return (
    <div className="flex items-center gap-4">
      <div className={`${kind === "link-preview" ? "aspect-[1200/630] w-48" : "h-24 w-24"} shrink-0 overflow-hidden rounded bg-neutral-100`}>
        {currentUrl && <img src={currentUrl} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="flex flex-col items-start gap-2 text-sm">
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0])}
          disabled={busy}
        />
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="btn-secondary">
          {status === "uploading" ? "Uploading…" : currentUrl ? "Replace image" : "Choose image"}
        </button>
        {currentUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              startRemove(async () => {
                await remove();
                router.refresh();
              })
            }
            className="text-neutral-500 hover:text-red-700"
          >
            {removing ? "Removing…" : "Remove image"}
          </button>
        )}
        {error && <p className="text-red-700">{error}</p>}
      </div>
    </div>
  );
}
