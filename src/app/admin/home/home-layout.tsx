"use client";

import { useOptimistic, useState, useTransition } from "react";
import { HOME_SECTIONS, type HomeSection } from "@/lib/home-sections";
import { saveHomeSections } from "./actions";

/** The home page's sections: drag (or use the arrows) to reorder, tick to show. Saves right away. */
export function HomeLayout({ sections: saved }: { sections: HomeSection[] }) {
  const [sections, setSections] = useOptimistic(saved);
  const [, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropOn, setDropOn] = useState<number | null>(null);

  /** Show the change at once, then save it. If saving fails, it snaps back. */
  const apply = (next: HomeSection[]) =>
    startTransition(async () => {
      setError("");
      setSections(next);
      const result = await saveHomeSections(next).catch(() => ({ error: "Couldn't save. Check your connection and try again." }));
      if (result.error) setError(result.error);
    });

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= sections.length) return;
    const next = [...sections];
    next.splice(to, 0, ...next.splice(from, 1));
    apply(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-neutral-500">
        Top to bottom, as on the home page. Drag or use the arrows to reorder; untick to hide. Changes save right away.
      </p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
        {sections.map((section, i) => {
          const label = HOME_SECTIONS[section.id];
          return (
            <li
              key={section.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", label); // Firefox needs some data to start a drag
                setDragging(i);
              }}
              onDragOver={(e) => {
                if (dragging === null || dragging === i) return setDropOn(null);
                e.preventDefault();
                setDropOn(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging !== null) move(dragging, i);
              }}
              onDragEnd={() => {
                setDragging(null);
                setDropOn(null);
              }}
              className={`flex items-center gap-3 py-2 sm:cursor-grab ${dragging === i ? "opacity-40" : ""} ${dropOn === i ? "bg-neutral-100" : ""}`}
            >
              {/* Grip dots: shows it can be dragged. */}
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="hidden shrink-0 text-neutral-400 sm:block">
                {[4, 8, 12].flatMap((y) => [6, 10].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="currentColor" />))}
              </svg>
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" checked={section.on} onChange={() => apply(sections.map((s) => (s.id === section.id ? { ...s, on: !s.on } : s)))} />
                <span className={section.on ? "" : "text-neutral-500 line-through"}>{label}</span>
              </label>
              <div className="flex items-center gap-2 text-sm">
                <button type="button" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => move(i, i - 1)} className="btn-secondary disabled:opacity-30">
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${label} down`}
                  disabled={i === sections.length - 1}
                  onClick={() => move(i, i + 1)}
                  className="btn-secondary disabled:opacity-30"
                >
                  ↓
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
