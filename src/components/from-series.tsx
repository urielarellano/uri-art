"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { FROM_SERIES } from "@/lib/series-link";

/**
 * Shows its children unless the page was opened from its series (?from=series).
 * Used for the Newer/Older bar of art and writing, which only gets in the way
 * while going through a series. The children are rendered on the server; only the
 * choice is made here, so the page itself can stay prerendered.
 */
export function UnlessFromSeries({ children }: { children: ReactNode }) {
  const fromSeries = useSearchParams().get(FROM_SERIES.key) === FROM_SERIES.value;
  return fromSeries ? null : children;
}
