"use client";

import { useEffect, useState } from "react";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { getVisitorId } from "@/lib/visitor";

type Count = { emoji: string; count: number; mine: boolean };
type Props = { kind: "art" | "post"; itemId: string; emojis: string[] };

/**
 * Emoji reactions at the bottom of an artwork's or writing's page. A grey
 * outline face; hovering (or clicking, which keeps it open) turns it yellow
 * and slides out a row:
 * - before reacting: the emojis to pick from;
 * - after: the emojis people picked, with counts, this visitor's one marked.
 *   Clicking it again takes the reaction back; clicking another switches.
 * One reaction per visitor (a random id in a cookie, see lib/visitor.ts).
 * Pages are pre-built, so counts load here in the browser.
 */
export function Reactions({ kind, itemId, emojis }: Props) {
  const [counts, setCounts] = useState<Count[]>([]);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = hover || pinned;
  const mine = counts.find((c) => c.mine)?.emoji ?? null;

  useEffect(() => {
    let current = true;
    getVisitorId()
      .then((visitor) => rpc("reaction_counts", { p_kind: kind, p_item: itemId, p_visitor: visitor }))
      .then((rows) => current && setCounts(rows))
      .catch(() => {}); // Counts are a nice extra; the page works without them.
    return () => {
      current = false;
    };
  }, [kind, itemId]);

  const react = async (emoji: string | null) => {
    if (busy) return;
    const before = counts;
    setCounts(applyLocally(counts, mine, emoji)); // Show it right away; the server's answer follows.
    setError("");
    setBusy(true);
    try {
      const visitor = await getVisitorId();
      setCounts(await rpc("set_reaction", { p_kind: kind, p_item: itemId, p_visitor: visitor, p_emoji: emoji }));
    } catch (e) {
      setCounts(before);
      setError(e instanceof Error ? e.message : "Couldn't react. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // In the offered order; after reacting, only the ones people picked.
  const shown = mine
    ? emojis.flatMap((emoji) => counts.filter((c) => c.emoji === emoji && c.count > 0))
    : emojis.map((emoji) => ({ emoji, count: 0, mine: false }));

  return (
    <div className="flex flex-col items-start gap-1">
      <div
        className="flex items-center gap-2"
        // Hover only with a mouse: on a phone, a tap is a click, which pins it open.
        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      >
        <button
          type="button"
          onClick={() => setPinned(!pinned)}
          aria-expanded={open}
          aria-label={mine ? `Your reaction: ${mine}. Show reactions` : "React"}
          title={mine ? "Reactions" : "React"}
          className="-m-1 p-1"
        >
          <Face colored={open} />
        </button>
        <div
          inert={!open}
          // Fades and slides in; wraps onto more lines when there are many (phones).
          className={`flex min-w-0 flex-wrap items-center gap-1 rounded-[1.25rem] border border-neutral-200 p-1 transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${
            open ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0"
          }`}
        >
          {shown.map(({ emoji, count, mine: picked }) => (
            <button
              key={emoji}
              type="button"
              onClick={() => react(picked ? null : emoji)}
              aria-pressed={picked}
              aria-label={picked ? `Take back ${emoji}` : `React with ${emoji}${count ? ` (${count})` : ""}`}
              title={picked ? "Your reaction (click to take it back)" : undefined}
              className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-lg leading-none transition-[background-color,transform] hover:scale-110 hover:bg-neutral-100 ${
                picked ? "bg-neutral-100 ring-1 ring-neutral-400" : ""
              }`}
            >
              <span>{emoji}</span>
              {count > 0 && <span className="text-xs tabular-nums text-neutral-600">{count}</span>}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** A face: grey outline at rest, yellow when the row is open. */
function Face({ colored }: { colored: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
      className={`block transition-[fill,stroke,color] duration-200 ${colored ? "text-amber-900" : "text-neutral-400"}`}
    >
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" className={`transition-[fill] duration-200 ${colored ? "fill-amber-300" : "fill-transparent"}`} />
      <circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="10" r="1.1" fill="currentColor" stroke="none" />
      <path d="M8.2 14.2a4.6 4.6 0 0 0 7.6 0" fill="none" stroke="currentColor" />
    </svg>
  );
}

/** The counts after this visitor's change, before the server confirms it. */
function applyLocally(counts: Count[], mine: string | null, next: string | null): Count[] {
  const result = counts
    .map((c) => (c.emoji === mine ? { ...c, count: c.count - 1, mine: false } : c))
    .filter((c) => c.count > 0);
  if (!next) return result;
  const existing = result.find((c) => c.emoji === next);
  return existing
    ? result.map((c) => (c.emoji === next ? { ...c, count: c.count + 1, mine: true } : c))
    : [...result, { emoji: next, count: 1, mine: true }];
}

/** Call a reaction function in Supabase straight from the browser (so its spam limit sees the visitor's address). */
async function rpc(name: "reaction_counts" | "set_reaction", args: Record<string, unknown>): Promise<Count[]> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(friendly(body?.message));
  return (body as { emoji: string; count: number | string; mine: boolean }[]).map((r) => ({ ...r, count: Number(r.count) }));
}

function friendly(message: string | undefined): string {
  if (message?.startsWith("Too many")) return message;
  return "Couldn't react. Try again.";
}
