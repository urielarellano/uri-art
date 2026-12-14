"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
const format = (iso: string, timeZone?: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));

/** A date and time in the viewer's own time zone (UTC until the page has loaded). */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noSubscribe,
    () => format(iso),
    () => `${format(iso, "UTC")} UTC`,
  );
  return <time dateTime={iso}>{text}</time>;
}
