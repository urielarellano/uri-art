"use client";

import { useState, type ReactNode } from "react";

type Way = "scratch" | "import";

/**
 * "New writing" with two buttons; each opens its form underneath. Clicking
 * the open one again closes it.
 */
export function NewWritingChoice({ scratch, importDoc }: { scratch: ReactNode; importDoc: ReactNode }) {
  const [open, setOpen] = useState<Way | null>(null);
  const button = (way: Way, label: string) => (
    <button
      type="button"
      aria-expanded={open === way}
      onClick={() => setOpen(open === way ? null : way)}
      className={open === way ? "btn" : "btn-secondary px-4! py-2!"}
    >
      {label}
    </button>
  );
  return (
    <section>
      <h1 className="mb-4 text-xl">New writing</h1>
      <div className="flex flex-wrap gap-3">
        {button("scratch", "Start from scratch")}
        {button("import", "Import from Google Docs")}
      </div>
      {open && (
        <div className="mt-6 rounded border border-neutral-200 p-4">
          {open === "scratch" ? scratch : importDoc}
        </div>
      )}
    </section>
  );
}
