import "server-only";

/** Pull the document ID out of a Google Docs link (or accept a bare ID). */
export function extractDocId(input: string): string | null {
  const text = input.trim();
  const fromUrl = /\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{20,})/.exec(text);
  if (fromUrl) return fromUrl[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(text)) return text;
  return null;
}

/**
 * Download a doc as HTML. Works when the doc is shared "Anyone with the link".
 * Throws an Error with a message meant for the person importing.
 */
export async function fetchGoogleDocHtml(docId: string): Promise<string> {
  const url = `https://docs.google.com/document/d/${docId}/export?format=html`;
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", redirect: "follow" });
  } catch {
    throw new Error("Couldn't reach Google Docs. Try again in a moment.");
  }

  const landedOnLogin = new URL(res.url).hostname === "accounts.google.com";
  if (landedOnLogin || res.status === 401 || res.status === 403) {
    throw new Error('Google wouldn\'t share this doc. In Google Docs, click Share and set General access to "Anyone with the link".');
  }
  if (res.status === 404) throw new Error("That doc doesn't exist. Check the link.");
  if (!res.ok) throw new Error(`Google Docs returned an error (${res.status}). Try again in a moment.`);

  const html = await res.text();
  if (!/<body/i.test(html)) throw new Error("Google sent back something that isn't a document.");
  return html;
}
