"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
let loading: Promise<TurnstileApi> | null = null;

/** Loads Cloudflare's script once, however many forms use it. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject());
    script.onerror = () => {
      loading = null;
      reject();
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Cloudflare Turnstile, the spam check for public forms. Put it inside the
 * <form>: it adds a hidden `cf-turnstile-response` field that the server
 * checks (lib/spam.ts). Invisible unless Cloudflare wants the visitor to click
 * a checkbox. A token works once, so give it a new `key` after each send.
 * Shows nothing without NEXT_PUBLIC_TURNSTILE_SITE_KEY.
 */
export function Turnstile() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!SITE_KEY) return;
    let id: string | undefined;
    let api: TurnstileApi | undefined;
    let gone = false;
    loadTurnstile()
      .then((loaded) => {
        if (gone || !ref.current) return;
        api = loaded;
        id = loaded.render(ref.current, {
          sitekey: SITE_KEY,
          appearance: "interaction-only",
          "refresh-expired": "auto",
          theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        });
      })
      // Blocked or offline: the form still sends, and the server decides.
      .catch(() => {});
    return () => {
      gone = true;
      if (id) api?.remove(id);
    };
  }, []);
  if (!SITE_KEY) return null;
  return <div ref={ref} className="empty:hidden" />;
}
