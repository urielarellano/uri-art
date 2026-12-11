"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

/**
 * A small dot in the site header, linking to /admin, shown only in a browser
 * that is logged in.
 * Public pages are pre-built and the same for everyone, so this checks the
 * browser's own Supabase login cookie instead of asking the server.
 * Not a security check: /admin itself still requires login.
 */
export function AdminLink() {
  const loggedIn = useSyncExternalStore(subscribe, hasAuthCookie, () => false);
  if (!loggedIn) return null;
  return (
    <Link
      href="/admin"
      aria-label="Admin"
      title="Admin"
      className="-m-2 inline-flex self-center p-2 text-neutral-300 hover:text-neutral-900"
    >
      {/* A small dot; the padding keeps it easy to tap on a phone. */}
      <span aria-hidden="true" className="block h-1.5 w-1.5 rounded-full bg-current" />
    </Link>
  );
}

const subscribe = () => () => {};

function hasAuthCookie() {
  return /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/.test(document.cookie);
}
