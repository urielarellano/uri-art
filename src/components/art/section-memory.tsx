"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";

/**
 * Remembers which art listing (overview, a grid page, a series) the visitor
 * last looked at, so a piece's page can link back to it. Stored per tab in
 * sessionStorage; moving between pieces with Newer/Older keeps the same target.
 */

const KEY = "art:lastSection";
type Section = { path: string; label: string };

/** Put on every art listing page. Renders nothing. */
export function RememberSection({ path, label }: Section) {
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ path, label }));
    } catch {
      // Storage can be blocked (private mode); the fallback link still works.
    }
  }, [path, label]);
  return null;
}

/** "← Sketches" style link back to the remembered listing, or the fallback. */
export function BackToSection({ fallback }: { fallback: Section }) {
  // Read once on the client; the server (and first paint) uses the fallback.
  const saved = useSyncExternalStore(subscribe, readSaved, () => null);
  const section = parseSection(saved) ?? fallback;
  return (
    <Link href={section.path} className="text-sm text-neutral-500 hover:text-neutral-900">
      ← {section.label}
    </Link>
  );
}

const subscribe = () => () => {};

function readSaved(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parseSection(raw: string | null): Section | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Section>;
    // Only trust paths inside /art.
    if (typeof value.path === "string" && value.path.startsWith("/art") && typeof value.label === "string") {
      return { path: value.path, label: value.label };
    }
  } catch {
    // Fall through.
  }
  return null;
}
