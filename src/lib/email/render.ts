import { mediaUrl } from "@/lib/supabase/env";
import { NAME_TOKEN, piecePath, type EmailBlock } from "./blocks";

/**
 * Turns an email's blocks into the HTML and plain text that gets sent.
 * Plain on purpose, like a letter: one narrow column, Helvetica, hairline dividers.
 * To restyle every email, change the constants below. Used on the server to
 * send, and in the admin editor's live preview (so no server-only code here).
 */

export const LINK_COLOR = "#b3261e";
const TEXT_COLOR = "#111111";
const MUTED_COLOR = "#666666";
const COLUMN = 550;
/** Pictures are never taller than this on screen (a phone shows them narrower, so rarely hits it). Outlook for Windows ignores it. */
const IMAGE_MAX_HEIGHT = 510;
export const FONT = "Helvetica,Arial,sans-serif";

export type RenderInput = {
  subject: string;
  /** Preview text: shown after the subject in the inbox list, invisible in the opened email. */
  preheader?: string;
  blocks: EmailBlock[];
  /** The "end of email" note from Email settings. */
  footer: string;
  /** Used where {{name}} is, for people without a first name. */
  fallbackName: string;
  /** The site's address without a trailing slash, for links and the footer. */
  siteUrl: string;
  to: {
    firstName: string;
    /** The unsubscribe page for this person; null in previews. */
    unsubscribeUrl: string | null;
  };
};

export type Rendered = {
  subject: string;
  html: string;
  text: string;
  /** What's inside <body> and the style on it, for the admin preview (which draws it without an iframe). */
  body: { html: string; style: string };
};

/** Big pictures in emails go through /email-image, which serves a smaller copy (see app/email-image). */
const emailImageUrl = (path: string, siteUrl: string) => `${siteUrl}/email-image/${path.split("/").map(encodeURIComponent).join("/")}`;

const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** A link address that's safe to put in an email: web or mailto addresses, or a path on this site. */
function safeUrl(url: string, siteUrl: string): string | null {
  if (/^(https?:\/\/|mailto:)\S+$/i.test(url)) return url;
  if (url.startsWith("/") && !url.startsWith("//")) return siteUrl + url;
  return null;
}

/** Bold and italic in text that is already escaped. */
const emphasis = (html: string) => html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");

function inlineHtml(raw: string, name: string, siteUrl: string): string {
  let out = "";
  let last = 0;
  for (const m of raw.matchAll(LINK)) {
    out += emphasis(esc(raw.slice(last, m.index)));
    const url = safeUrl(m[2], siteUrl);
    out += url ? `<a href="${esc(url)}" style="color:${LINK_COLOR};">${emphasis(esc(m[1]))}</a>` : emphasis(esc(m[0]));
    last = m.index + m[0].length;
  }
  out += emphasis(esc(raw.slice(last)));
  return out.replaceAll(NAME_TOKEN, esc(name)).replace(/\r?\n/g, "<br>");
}

function inlineText(raw: string, name: string, siteUrl: string): string {
  return raw
    .replace(LINK, (whole, label: string, url: string) => {
      const safe = safeUrl(url, siteUrl);
      return safe ? `${label} (${safe})` : whole;
    })
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replaceAll(NAME_TOKEN, name);
}

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

const P = `margin:0 0 1.5em;`;

export function renderEmail({ subject, preheader = "", blocks, footer, fallbackName, siteUrl, to }: RenderInput): Rendered {
  const name = to.firstName.trim() || fallbackName;
  const host = new URL(siteUrl).host;
  const html: string[] = [];
  const text: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case "text":
        for (const p of paragraphs(block.text)) {
          html.push(`<p style="${P}">${inlineHtml(p, name, siteUrl)}</p>`);
          text.push(inlineText(p, name, siteUrl));
        }
        break;
      case "heading":
        if (!block.text.trim()) break;
        html.push(
          `<h1 style="margin:0 0 1em;font-size:26px;line-height:1.3;text-align:center;">${inlineHtml(block.text, name, siteUrl)}</h1>`,
        );
        text.push(inlineText(block.text, name, siteUrl).toUpperCase());
        break;
      case "image": {
        const src = emailImageUrl(block.path, siteUrl);
        const href = block.href ? safeUrl(block.href, siteUrl) : null;
        const img = `<img src="${esc(src)}" alt="${esc(block.alt)}" width="${COLUMN}" style="display:block;width:auto;max-width:100%;max-height:${IMAGE_MAX_HEIGHT}px;height:auto;border:0;">`;
        const caption = href && block.caption?.trim() ? block.caption.trim() : "";
        const captionHtml = caption
          ? `<div style="margin:0.5em 0 0;font-size:13px;line-height:1.4;"><a href="${esc(href!)}" style="color:${MUTED_COLOR};">${esc(caption)}</a></div>`
          : "";
        html.push(`<div style="${P}">${href ? `<a href="${esc(href)}">${img}</a>` : img}${captionHtml}</div>`);
        text.push(block.alt ? `[Image: ${block.alt}]` : "[Image]");
        if (caption) text.push(caption);
        if (href) text.push(href);
        break;
      }
      case "piece": {
        const url = siteUrl + piecePath(block.kind, block.slug);
        const title = block.title.trim() || "Untitled";
        const thumb = block.thumbPath
          ? `<td width="140" valign="top" style="width:140px;padding-right:16px;"><a href="${esc(url)}"><img src="${esc(mediaUrl(block.thumbPath))}" alt="${esc(title)}" width="140" style="display:block;width:140px;height:auto;border:0;"></a></td>`
          : "";
        const summary = block.summary.trim()
          ? `<p style="margin:0;font-size:14px;line-height:1.5;color:${MUTED_COLOR};">${inlineHtml(block.summary.trim(), name, siteUrl)}</p>`
          : "";
        html.push(
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 1.5em;"><tr>${thumb}<td valign="top"><p style="margin:0 0 0.4em;font-size:16px;"><a href="${esc(url)}" style="color:${LINK_COLOR};font-weight:bold;">${esc(title)}</a></p>${summary}</td></tr></table>`,
        );
        text.push([title, block.summary.trim() && inlineText(block.summary.trim(), name, siteUrl), url].filter(Boolean).join("\n"));
        break;
      }
      case "divider":
        html.push(`<hr style="border:0;border-top:1px solid #bbbbbb;margin:2em 0;">`);
        text.push("---");
        break;
    }
  }

  // The end-of-email note, then the unsubscribe line every list email must have.
  const footerParagraphs = paragraphs(footer);
  const unsubscribeHref = to.unsubscribeUrl ?? "#";
  const small = `margin:0 0 1em;font-size:13px;line-height:1.5;color:${MUTED_COLOR};`;
  html.push(`<hr style="border:0;border-top:1px solid #bbbbbb;margin:2.5em 0 1.5em;">`);
  for (const p of footerParagraphs) html.push(`<p style="${small}">${inlineHtml(p, name, siteUrl).replaceAll(`color:${LINK_COLOR}`, `color:${MUTED_COLOR}`)}</p>`);
  html.push(
    `<p style="${small}">You're getting this because you signed up at ${esc(host)}. <a href="${esc(unsubscribeHref)}" style="color:${MUTED_COLOR};">Unsubscribe</a></p>`,
  );
  text.push("--", ...footerParagraphs.map((p) => inlineText(p, name, siteUrl)));
  text.push(`You're getting this because you signed up at ${host}.`, `Unsubscribe: ${to.unsubscribeUrl ?? "(link in the real email)"}`);

  const finalSubject = subject.replaceAll(NAME_TOKEN, name).replace(/\s+/g, " ").trim();
  const bodyStyle = `margin:0;padding:24px 16px;background:#ffffff;color:${TEXT_COLOR};font-family:${FONT};font-size:16px;line-height:1.5;letter-spacing:0.025em;overflow-wrap:break-word;`;
  // Hidden text some inbox lists show after the subject; padded so the email's own first words don't follow it.
  const hiddenPreheader = preheader.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader.replaceAll(NAME_TOKEN, name).trim())}${"&nbsp;&zwnj;".repeat(80)}</div>\n`
    : "";
  const bodyHtml = `<div style="max-width:${COLUMN}px;margin:0;">
${hiddenPreheader}${html.join("\n")}
</div>`;
  return {
    subject: finalSubject,
    body: { html: bodyHtml, style: bodyStyle },
    html: `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(finalSubject)}</title>
</head>
<body style="${bodyStyle}">
${bodyHtml}
</body>
</html>`,
    text: text.join("\n\n"),
  };
}
