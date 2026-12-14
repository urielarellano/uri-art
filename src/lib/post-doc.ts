/**
 * The content of a post written in the admin: paragraphs of normal and bold
 * text, with artworks in between. It's the editor's own JSON format, limited to
 * what's listed here. To allow more (e.g. italic), add it here, in the editor
 * and in components/art-post.tsx.
 */

export type Inline = { type: "text"; text: string; marks?: { type: "bold" }[] } | { type: "hardBreak" };
export type Paragraph = { type: "paragraph"; content?: Inline[] };
export type ArtBlock = { type: "artwork"; attrs: { id: string } };
export type PostDoc = { type: "doc"; content: (Paragraph | ArtBlock)[] };

/** Everything the editor edits. */
export type PostContent = { title: string; slug: string; excerpt: string; body: PostDoc };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null;
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);

/** Keep only what a post may contain. Also makes equal documents compare equal. */
export function cleanDoc(input: unknown): PostDoc {
  const content: PostDoc["content"] = [];
  for (const block of list(isObject(input) ? input.content : null)) {
    if (block.type === "artwork") {
      const id = isObject(block.attrs) ? block.attrs.id : null;
      if (typeof id === "string" && UUID.test(id)) content.push({ type: "artwork", attrs: { id } });
    } else if (block.type === "paragraph") {
      const inline = list(block.content).flatMap(cleanInline);
      content.push(inline.length ? { type: "paragraph", content: inline } : { type: "paragraph" });
    }
  }
  // The editor always keeps an empty line at the end to type in. Don't save it.
  while (content.length && isEmptyParagraph(content[content.length - 1])) content.pop();
  return { type: "doc", content };
}

function cleanInline(node: Json): Inline[] {
  if (node.type === "hardBreak") return [{ type: "hardBreak" }];
  if (node.type !== "text" || typeof node.text !== "string" || !node.text) return [];
  const bold = list(node.marks).some((m) => m.type === "bold");
  return [bold ? { type: "text", text: node.text, marks: [{ type: "bold" }] } : { type: "text", text: node.text }];
}

export function cleanContent(input: PostContent): PostContent {
  return {
    title: String(input.title ?? ""),
    slug: String(input.slug ?? ""),
    excerpt: String(input.excerpt ?? ""),
    body: cleanDoc(input.body),
  };
}

export function sameContent(a: PostContent, b: PostContent): boolean {
  return JSON.stringify(cleanContent(a)) === JSON.stringify(cleanContent(b));
}

export function isEmptyContent({ title, excerpt, body }: PostContent): boolean {
  return !title.trim() && !excerpt.trim() && !cleanDoc(body).content.length;
}

export function isEmptyParagraph(block: PostDoc["content"][number]): boolean {
  return block.type === "paragraph" && !block.content?.length;
}

/** Artworks in the post, in order, each once. */
export function artIdsIn(doc: PostDoc): string[] {
  return [...new Set(doc.content.flatMap((b) => (b.type === "artwork" ? [b.attrs.id] : [])))];
}

export function countWords(doc: PostDoc): number {
  return doc.content
    .map((b) => (b.type === "paragraph" ? (b.content ?? []).map((i) => (i.type === "text" ? i.text : " ")).join("") : ""))
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
}
