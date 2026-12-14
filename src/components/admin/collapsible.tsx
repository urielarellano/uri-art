"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/**
 * An admin section that opens and closes by clicking its title, and stays as
 * it was left when moving between admin tabs (or coming back later): kept in
 * this browser's localStorage under `id`.
 */
export function Collapsible({ id, title, defaultOpen = false, children }: { id: string; title: string; defaultOpen?: boolean; children: ReactNode }) {
  const key = `admin-open:${id}`;
  const saved = useSyncExternalStore(subscribe, () => read(key), () => null);
  const open = saved === null ? defaultOpen : saved === "1";
  const toggle = () => {
    try {
      localStorage.setItem(key, open ? "0" : "1");
    } catch {
      // Storage blocked: it still toggles for now (below).
      fallback.set(key, open ? "0" : "1");
    }
    window.dispatchEvent(new Event(CHANGE));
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
      {open && <div className="pb-6 pt-2">{children}</div>}
    </section>
  );
}

const CHANGE = "admin-collapsible";
const fallback = new Map<string, string>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? fallback.get(key) ?? null;
  } catch {
    return fallback.get(key) ?? null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  return () => window.removeEventListener(CHANGE, onChange);
}
