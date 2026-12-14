"use client";

import { useEffect, useRef } from "react";

type Props = {
  /** The starting time (ISO), or null for empty. */
  defaultValue: string | null;
  /** With a name, the chosen time is sent with the form as ISO (empty if none). */
  name?: string;
  onChange?: (iso: string | null) => void;
  className?: string;
  "aria-label"?: string;
};

/** "YYYY-MM-DDTHH:mm" in this computer's time zone, as datetime-local inputs use. */
const toLocalValue = (date: Date) => {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
};

/**
 * A date and time picker in this computer's time zone that hands out the time as
 * ISO, the same everywhere. The picker is filled in after loading, because the
 * server doesn't know the time zone.
 */
export function DateTimeInput({ defaultValue, name, onChange, className = "field", ...rest }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isoRef = useRef<HTMLInputElement>(null);

  // Runs before the surrounding SaveForm notes its starting values, and only
  // touches the visible picker, so the form doesn't count it as a change.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    if (defaultValue) input.value = toLocalValue(new Date(defaultValue));
    input.min = toLocalValue(new Date());
  }, [defaultValue]);

  return (
    <>
      <input
        ref={inputRef}
        type="datetime-local"
        aria-label={rest["aria-label"]}
        className={className}
        onChange={(e) => {
          const iso = e.target.value ? new Date(e.target.value).toISOString() : null;
          if (isoRef.current) isoRef.current.value = iso ?? "";
          onChange?.(iso);
        }}
      />
      {name && <input ref={isoRef} type="hidden" name={name} defaultValue={defaultValue ?? ""} />}
    </>
  );
}
