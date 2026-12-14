/**
 * A random id for this browser, so each visitor can react once per piece.
 * Not tied to who they are. Kept in localStorage and in a long-lasting cookie
 * set by the server (app/api/visitor/route.ts), like the light/dark choice.
 * Browser-only.
 */
export const VISITOR_KEY = "visitor";

const RENEWED_KEY = "visitor-renewed";
const RENEW_EVERY_MS = 30 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let pending: Promise<string> | null = null;

export function getVisitorId(): Promise<string> {
  pending ??= find().catch((error) => {
    pending = null;
    throw error;
  });
  return pending;
}

async function find(): Promise<string> {
  const stored = read(() => localStorage.getItem(VISITOR_KEY));
  const fromCookie = document.cookie.match(new RegExp(`(?:^|; )${VISITOR_KEY}=([^;]+)`))?.[1];
  const known = [stored, fromCookie].find((id): id is string => !!id && UUID.test(id));
  if (known) {
    read(() => localStorage.setItem(VISITOR_KEY, known));
    // About once a month, renew the cookie so it never runs out.
    if (Date.now() - Number(read(() => localStorage.getItem(RENEWED_KEY)) ?? 0) > RENEW_EVERY_MS) void save(known);
    return known;
  }
  return save();
}

/** Ask the server to set (or renew) the cookie; it makes a new id if none is given. */
async function save(id?: string): Promise<string> {
  const response = await fetch("/api/visitor", { method: "POST", body: id ?? "" });
  if (!response.ok) throw new Error("Couldn't start reacting. Try again.");
  const { id: saved } = (await response.json()) as { id: string };
  read(() => {
    localStorage.setItem(VISITOR_KEY, saved);
    localStorage.setItem(RENEWED_KEY, String(Date.now()));
  });
  return saved;
}

/** localStorage can be blocked (private mode); then only the cookie is used. */
function read<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
