"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

const COOKIE = "admin-open"; // Keep in step with collapsible.tsx.

/** The title bar and body of a Collapsible. `children` is empty while the server saw the section closed. */
export function CollapsibleShell({ id, title, open: serverOpen, children }: { id: string; title: string; open: boolean; children?: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(serverOpen);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    remember(id, next);
    // The server left this section out while it was closed: ask it for the page again, now with it.
    if (next && !children) router.refresh();
  };

  return (
    <section className="border-b border-neutral-200 pb-2">
      <h2>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-4 py-3 text-left text-xl hover:text-neutral-600"
        >
          {title}
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`shrink-0 text-neutral-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          >
            <path d="m3 6 5 5 5-5" />
          </svg>
        </button>
      </h2>
      {open && <div className="pb-6 pt-2">{children ?? <p className="text-sm text-neutral-500">Loading…</p>}</div>}
    </section>
  );
}

/** Saves this section's state in the cookie the server reads (for a year, admin pages only). */
function remember(id: string, open: boolean) {
  const entries = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)
    .split(",")
    .filter((entry) => entry && !entry.startsWith(`${id}:`));
  const value = [...(entries ?? []), `${id}:${open ? 1 : 0}`].join(",");
  document.cookie = `${COOKIE}=${value}; path=/admin; max-age=31536000; samesite=lax`;
}
