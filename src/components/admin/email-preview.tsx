"use client";

import { useEffect, useMemo, useRef } from "react";
import type { EmailBlock } from "@/lib/email/blocks";
import { renderEmail } from "@/lib/email/render";

type Props = {
  subject: string;
  preheader?: string;
  blocks: EmailBlock[];
  footer: string;
  fallbackName: string;
  siteUrl: string;
  /** A real subscriber's first name, to show how {{name}} looks. Empty shows the fallback word. */
  previewName: string;
};

/**
 * The email as it will arrive, drawn with the same code that sends it.
 *
 * It's drawn inside a shadow root rather than an iframe: the admin's styles
 * can't reach in (and the email's can't leak out), but it's part of the page,
 * so on a phone it just scrolls with the page and its links work normally.
 */
export function EmailPreview({ subject, preheader, blocks, footer, fallbackName, siteUrl, previewName }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);

  const rendered = useMemo(
    () => renderEmail({ subject, preheader, blocks, footer, fallbackName, siteUrl, to: { firstName: previewName, unsubscribeUrl: null } }),
    [subject, preheader, blocks, footer, fallbackName, siteUrl, previewName],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    // Links open in a new tab, so a click doesn't take you away from the draft.
    const html = rendered.body.html.replaceAll("<a ", '<a target="_blank" rel="noopener" ');
    root.innerHTML = `<style>:host{display:block}</style><div style="${rendered.body.style}">${html}</div>`;
  }, [rendered]);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        <span className="text-neutral-500">Subject: </span>
        {rendered.subject || <span className="text-neutral-500">(none yet)</span>}
      </p>
      {/* A tall side panel with its own scrolling on wide screens; the full email, scrolling with the page, on narrow ones. */}
      <div ref={hostRef} className="overflow-hidden rounded border border-neutral-300 bg-white lg:h-[75vh] lg:min-h-[34rem] lg:overflow-y-auto" />
    </div>
  );
}
