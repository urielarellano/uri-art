import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { CollapsibleShell } from "./collapsible-shell";

/**
 * An admin section that opens and closes by clicking its title, and stays as it
 * was left (kept in a cookie under `id`, see collapsible-shell.tsx).
 *
 * The server reads that cookie, so the page already comes out open or closed
 * as it was left (no flash of the wrong state). Closed sections are still
 * loaded, in parallel with the rest, so opening one is instant.
 */
export function Collapsible(props: { id: string; title: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <Suspense fallback={<CollapsibleShell id={props.id} title={props.title} open={props.defaultOpen ?? false} />}>
      <Section {...props} />
    </Suspense>
  );
}

async function Section({ id, title, defaultOpen = false, children }: { id: string; title: string; defaultOpen?: boolean; children: ReactNode }) {
  const saved = (await cookies()).get(COOKIE)?.value ?? "";
  const mine = saved.split(",").find((entry) => entry.startsWith(`${id}:`));
  const open = mine ? mine.endsWith(":1") : defaultOpen;
  return (
    <CollapsibleShell id={id} title={title} open={open}>
      {children}
    </CollapsibleShell>
  );
}

/** Holds "id:1" (open) or "id:0" (closed) for every section toggled so far, comma separated. */
export const COOKIE = "admin-open";
