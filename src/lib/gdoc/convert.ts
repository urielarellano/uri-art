/**
 * Turns a Google Docs HTML export into clean, safe HTML for the site.
 *
 * The output is built from scratch (allowlist), never copied from the input,
 * so nothing from Google's markup gets through except what is handled here:
 * paragraphs, headings, lists, alignment, relative text size, bold/italic/
 * underline/strikethrough, super/subscript, links, line breaks and images.
 *
 * Images are not uploaded here. Each one becomes <img src="gdoc-image:N">,
 * and the caller swaps those placeholders for real URLs after uploading.
 */
import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";

/** Google Docs' default body size. Sizes are stored relative to it. */
const BASE_PT = 11;
/** Text width of a default Docs page (8.5in minus 1in margins) in CSS px. */
const DOC_CONTENT_PX = 624;

export type ExtractedImage =
  | { kind: "data"; index: number; mime: string; base64: string; width?: number }
  | { kind: "url"; index: number; url: string; width?: number };

export type ConvertResult = {
  html: string;
  images: ExtractedImage[];
  /** The first line of text, useful as a default title. */
  firstLine: string;
};

type Style = {
  align?: "left" | "center" | "right" | "justify";
  sizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  vAlign?: "super" | "sub";
};

const PLACEHOLDER_PREFIX = "gdoc-image:";
export const imagePlaceholder = (i: number) => `${PLACEHOLDER_PREFIX}${i}`;

export function convertGoogleDocHtml(source: string): ConvertResult {
  const $ = cheerio.load(source);
  const classStyles = parseClassStyles($("style").text());
  const images: ExtractedImage[] = [];

  const styleOf = (el: Element): Style => {
    const merged: Style = {};
    for (const cls of (el.attribs.class ?? "").split(/\s+/)) {
      Object.assign(merged, classStyles.get(cls));
    }
    // Some exports put styles inline instead of in classes.
    Object.assign(merged, parseDeclarations(el.attribs.style ?? ""));
    return merged;
  };

  /** Inline content of a block: text runs, links, breaks, images. */
  const renderInline = (nodes: AnyNode[], inherited: Style): string => {
    let out = "";
    for (const node of nodes) {
      if (node.type === "text") {
        out += esc(node.data);
        continue;
      }
      if (node.type !== "tag") continue;
      const el = node as Element;
      const tag = el.name.toLowerCase();

      if (tag === "br") {
        out += "<br>";
      } else if (tag === "img") {
        out += renderImage(el);
      } else if (tag === "a") {
        const href = cleanHref(el.attribs.href);
        const inner = renderInline(el.children, inherited);
        // Footnote/comment anchors point inside the doc; drop the link, keep text.
        out += href ? `<a href="${esc(href)}" rel="noopener">${inner}</a>` : inner;
      } else if (tag === "sup" || tag === "sub") {
        // Google puts footnote and comment markers in <sup><a href="#...">.
        if ($(el).find('a[href^="#"]').length) continue;
        out += `<${tag}>${renderInline(el.children, inherited)}</${tag}>`;
      } else {
        // span and anything unknown: apply its styles, keep its content.
        const own = styleOf(el);
        out += wrapStyled(renderInline(el.children, { ...inherited, ...own }), own, inherited);
      }
    }
    return out;
  };

  const renderImage = (el: Element): string => {
    const src = el.attribs.src ?? "";
    const width = pxFromStyle(el.attribs.style ?? "", "width");
    const index = images.length;
    const dataMatch = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(src);
    if (dataMatch) {
      images.push({ kind: "data", index, mime: dataMatch[1], base64: dataMatch[2], width });
    } else if (/^https?:\/\//i.test(src)) {
      images.push({ kind: "url", index, url: src, width });
    } else {
      return "";
    }
    // Keep the image's share of the Docs page width (6.5in = 624px), so it
    // scales with the reading column. Only a number we computed goes in.
    const pct = width ? Math.min(100, Math.round((width / DOC_CONTENT_PX) * 1000) / 10) : 100;
    return `<img src="${imagePlaceholder(index)}" alt="" style="width:${pct}%">`;
  };

  const blocks: string[] = [];
  const renderBlock = (el: Element) => {
    const tag = el.name.toLowerCase();
    const style = styleOf(el);

    if (/^h[1-6]$/.test(tag) || tag === "p") {
      // Span sizes inside a heading are measured against the heading's size.
      const inner = renderInline(el.children, { sizePt: classStyles.get(`tag:${tag}`)?.sizePt });
      const cls = blockClasses(style, !hasContent(inner));
      blocks.push(`<${tag}${cls}>${inner}</${tag}>`);
    } else if (tag === "ul" || tag === "ol") {
      const items = $(el)
        .children("li")
        .toArray()
        .map((li) => `<li${blockClasses(styleOf(li), false)}>${renderInline(li.children, {})}</li>`);
      // Google exports each list item in its own <ul>; merge neighbours.
      const last = blocks.at(-1);
      if (last?.startsWith(`<${tag}>`)) {
        blocks[blocks.length - 1] = last.replace(new RegExp(`</${tag}>$`), items.join("") + `</${tag}>`);
      } else {
        blocks.push(`<${tag}>${items.join("")}</${tag}>`);
      }
    } else if (tag === "hr") {
      blocks.push("<hr>");
    } else if (tag === "table") {
      // Tables are rare in essays; keep the text, one paragraph per cell.
      $(el)
        .find("td, th")
        .each((_, cell) => {
          $(cell).children().toArray().forEach((c) => renderBlock(c as Element));
        });
    } else if (tag === "div") {
      // Footnotes and comments live in trailing divs; skip them.
      if ($(el).find('a[href^="#"]').length && $(el).find('a[id^="ftnt"], a[id^="cmnt"]').length) return;
      $(el).children().toArray().forEach((c) => renderBlock(c as Element));
    }
  };

  $("body")
    .children()
    .toArray()
    .forEach((c) => renderBlock(c as Element));

  // Drop blank paragraphs at the very start and end.
  while (blocks[0]?.includes("gd-blank")) blocks.shift();
  while (blocks.at(-1)?.includes("gd-blank")) blocks.pop();

  const firstLine =
    $("body p, body h1, body h2, body h3, body h4, body h5, body h6")
      .toArray()
      .map((el) => $(el).text().replace(/\s+/g, " ").trim())
      .find((t) => t.length > 0)
      ?.slice(0, 200) ?? "";
  return { html: blocks.join("\n"), images, firstLine };
}

/** Replace gdoc-image:N placeholders with uploaded URLs. */
export function fillImagePlaceholders(html: string, urls: Map<number, string>): string {
  return html.replace(/src="gdoc-image:(\d+)"/g, (whole, n) => {
    const url = urls.get(Number(n));
    return url ? `src="${esc(url)}"` : whole;
  });
}

// ---------- helpers ----------

function blockClasses(style: Style, blank: boolean): string {
  const classes: string[] = [];
  if (blank) classes.push("gd-blank");
  if (style.align && style.align !== "left") classes.push(`gd-${style.align}`);
  return classes.length ? ` class="${classes.join(" ")}"` : "";
}

/** Wrap content in the tags for the styles this span adds over its parent. */
function wrapStyled(inner: string, own: Style, parent: Style): string {
  if (!inner) return "";
  let out = inner;
  if (own.vAlign && own.vAlign !== parent.vAlign) out = `<${own.vAlign}>${out}</${own.vAlign}>`;
  if (own.strike && !parent.strike) out = `<s>${out}</s>`;
  if (own.underline && !parent.underline) out = `<u>${out}</u>`;
  if (own.italic && !parent.italic) out = `<em>${out}</em>`;
  if (own.bold && !parent.bold) out = `<strong>${out}</strong>`;
  const size = own.sizePt;
  if (size && size !== (parent.sizePt ?? BASE_PT)) {
    const rel = Math.round((size / (parent.sizePt ?? BASE_PT)) * 100) / 100;
    // Only a number we computed goes into the style attribute.
    out = `<span class="gd-size" style="--s:${rel}">${out}</span>`;
  }
  return out;
}

function hasContent(inner: string): boolean {
  return /<img/.test(inner) || inner.replace(/<[^>]+>/g, "").replace(/&nbsp;|\s/g, "").length > 0;
}

function parseClassStyles(css: string): Map<string, Style> {
  const map = new Map<string, Style>();
  for (const m of css.matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)) {
    map.set(m[1], { ...map.get(m[1]), ...parseDeclarations(m[2]) });
  }
  // Heading sizes come from tag rules like h1{font-size:20pt}.
  for (const m of css.matchAll(/(?:^|[}\s,])(h[1-6])\s*\{([^}]*)\}/g)) {
    map.set(`tag:${m[1]}`, parseDeclarations(m[2]));
  }
  return map;
}

function parseDeclarations(decls: string): Style {
  const s: Style = {};
  for (const part of decls.split(";")) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim().toLowerCase();
    switch (prop) {
      case "text-align":
        if (value === "center" || value === "right" || value === "justify" || value === "left") s.align = value;
        break;
      case "font-size": {
        const pt = /^([\d.]+)pt$/.exec(value);
        const px = /^([\d.]+)px$/.exec(value);
        if (pt) s.sizePt = Number(pt[1]);
        else if (px) s.sizePt = Number(px[1]) * 0.75;
        break;
      }
      case "font-weight":
        s.bold = value === "bold" || Number(value) >= 600;
        break;
      case "font-style":
        s.italic = value === "italic";
        break;
      case "text-decoration":
      case "text-decoration-line":
        s.underline = value.includes("underline");
        s.strike = value.includes("line-through");
        break;
      case "vertical-align":
        if (value === "super" || value === "sub") s.vAlign = value;
        break;
    }
  }
  return s;
}

function pxFromStyle(style: string, prop: string): number | undefined {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([\\d.]+)px`, "i").exec(style);
  return m ? Number(m[1]) : undefined;
}

/** Google wraps links as google.com/url?q=REAL. Unwrap and allow only safe schemes. */
function cleanHref(href: string | undefined): string | null {
  if (!href || href.startsWith("#")) return null;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.hostname.endsWith("google.com") && url.pathname === "/url" && url.searchParams.get("q")) {
    try {
      url = new URL(url.searchParams.get("q")!);
    } catch {
      return null;
    }
  }
  return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.toString() : null;
}

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/ /g, "&nbsp;");
}
