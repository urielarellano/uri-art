
/**
 * What an email is made of: a list of blocks, saved as JSON in `emails.blocks`.
 * No server-only code in here, so the admin editor can use it in the browser.
 *
 * Text blocks use a tiny format: a blank line starts a new paragraph,
 * **bold**, *italic*, [link text](https://address), and {{name}} for the
 * reader's first name (or the fallback word set in Email settings).
 */
export type EmailBlock = { id: string } & (
  | { type: "text"; text: string }
  | { type: "heading"; text: string }
  | {
      type: "image";
      /** A path in the media bucket: art/<id>/large.webp (from the site) or email/<id>/large.webp (uploaded for this email). */
      path: string;
      alt: string;
      /** Where a click goes: "" for nowhere, a full address, or a path on this site like /art/some-piece. */
      href: string;
      /** Small linked text under the image (e.g. "Click to see the artwork page"). Empty for none; only shown when there's a link. */
      caption?: string;
    }
  | {
      type: "piece";
      kind: "art" | "post";
      slug: string;
      title: string;
      /** A few sentences; editable after picking. */
      summary: string;
      /** The thumbnail's path in the media bucket. */
      thumbPath: string | null;
    }
  | { type: "divider" }
);

export type BlockType = EmailBlock["type"];

export const MAX_BLOCKS = 80;
export const ART_CAPTION = "Click to see the artwork page";
export const NAME_TOKEN = "{{name}}";

export function newBlockId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Where a piece lives on the site. */
export const piecePath = (kind: "art" | "post", slug: string) => `/${kind === "art" ? "art" : "writing"}/${encodeURIComponent(slug)}`;

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
/** A file path inside the media bucket (nothing that climbs out of it). */
const isMediaPath = (path: unknown): path is string =>
  typeof path === "string" && path.length < 300 && /^[\w\-./]+$/.test(path) && !path.includes("..") && !path.startsWith("/");
const isSafeHref = (href: string) => href === "" || /^https?:\/\/\S+$/i.test(href) || /^\/[^\s/]/.test(href) || href === "/";

/** Checks and tidies blocks that came from the browser, dropping anything that isn't valid. */
export function cleanBlocks(input: unknown): EmailBlock[] {
  if (!Array.isArray(input)) return [];
  const blocks: EmailBlock[] = [];
  for (const raw of input.slice(0, MAX_BLOCKS)) {
    if (!raw || typeof raw !== "object") continue;
    const b = raw as Record<string, unknown>;
    const id = str(b.id, 20).replace(/[^a-z0-9]/gi, "") || newBlockId();
    switch (b.type) {
      case "text":
        blocks.push({ id, type: "text", text: str(b.text, 20000) });
        break;
      case "heading":
        blocks.push({ id, type: "heading", text: str(b.text, 300) });
        break;
      case "image": {
        const path = b.path;
        const ok = isMediaPath(path);
        const href = str(b.href, 500).trim();
        if (ok) blocks.push({ id, type: "image", path: path as string, alt: str(b.alt, 300), href: isSafeHref(href) ? href : "", caption: str(b.caption, 200) });
        break;
      }
      case "piece": {
        const kind = b.kind === "post" ? "post" : "art";
        const slug = str(b.slug, 200);
        const thumb = b.thumbPath;
        const thumbOk = thumb === null || isMediaPath(thumb);
        if (slug && thumbOk) {
          blocks.push({ id, type: "piece", kind, slug, title: str(b.title, 300), summary: str(b.summary, 1000), thumbPath: (thumb as string | null) ?? null });
        }
        break;
      }
      case "divider":
        blocks.push({ id, type: "divider" });
        break;
    }
  }
  return blocks;
}

/** True if there's nothing to send: no blocks, or only blank text. */
export function isEmptyEmail(blocks: EmailBlock[]): boolean {
  return !blocks.some((b) => (b.type === "text" || b.type === "heading" ? b.text.trim() !== "" : true));
}
