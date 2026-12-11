"use client";

import { useRef } from "react";

type Props = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  /** File name offered when downloading, e.g. "embodimentinspiration.webp". */
  downloadName: string;
};

/**
 * The artwork image on its page. Clicking it opens a full-screen view on a dark
 * background. Close with the ✕, Escape, or a click anywhere outside the buttons.
 * Uses <dialog>, so focus, Escape and screen readers are handled by the browser.
 */
export function LightboxImage({ src, alt, width, height, downloadName }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = () => dialogRef.current?.showModal();
  const close = () => dialogRef.current?.close();

  return (
    <>
      <button type="button" onClick={open} className="block w-full cursor-zoom-in" aria-label={`View ${alt} larger`}>
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          className="mx-auto h-auto max-h-[85vh] w-auto max-w-full bg-neutral-100"
        />
      </button>

      <dialog
        ref={dialogRef}
        onClick={(e) => {
          // A click anywhere closes it, except on the Download link.
          if (!(e.target as HTMLElement).closest("a")) close();
        }}
        className="lightbox m-0 h-dvh max-h-none w-dvw max-w-none cursor-zoom-out bg-transparent p-0 outline-none"
        aria-label={alt}
      >
        <div className="flex h-full w-full items-center justify-center p-3 sm:p-8">
          <img src={src} alt={alt} className="max-h-full max-w-full object-contain shadow-2xl" />
        </div>
        <div className="absolute right-3 top-3 flex items-center gap-2 text-sm sm:right-5 sm:top-5">
          <a
            href={`${src}?download=${encodeURIComponent(downloadName)}`}
            className="rounded bg-black/50 px-3 py-1.5 text-white hover:bg-black/70"
          >
            Download
          </a>
          <button
            type="button"
            onClick={close}
            className="rounded bg-black/50 px-3 py-1.5 text-white hover:bg-black/70"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      </dialog>
    </>
  );
}
