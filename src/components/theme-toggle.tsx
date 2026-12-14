"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { THEME_FADE_MS, THEME_KEY } from "@/lib/theme";

/**
 * Sun/moon button that switches between light and dark mode. Shows the moon
 * in light mode (click for dark) and the sun in dark mode (click for light).
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  // Null on the server and the first paint: the mode is only known in the browser.
  const dark = useSyncExternalStore(subscribe, isDark, () => null);
  // Only animate after a click, not when the page loads in dark mode.
  const [clicked, setClicked] = useState(false);
  useEffect(renewSavedChoice, []);
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const motion = clicked ? "transition-[transform,opacity] duration-[400ms] ease-in-out motion-reduce:transition-none" : "";
  const shown = "rotate-0 scale-100 opacity-100";
  return (
    <button
      type="button"
      onClick={() => {
        setClicked(true);
        setDark(!isDark());
      }}
      aria-label={label}
      title={label}
      className={`-m-2 inline-flex self-center p-2 text-neutral-500 hover:text-neutral-900 ${className}`}
    >
      {/* Both icons on top of each other: one spins and shrinks away as the other spins in. */}
      <span aria-hidden="true" className={`relative block h-[18px] w-[18px] ${dark === null ? "invisible" : ""}`}>
        <Icon className={`${motion} ${dark ? shown : "-rotate-90 scale-50 opacity-0"}`}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </Icon>
        <Icon className={`${motion} ${dark ? "rotate-90 scale-50 opacity-0" : shown}`}>
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        </Icon>
      </span>
    </button>
  );
}

function Icon({ className, children }: { className: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`absolute inset-0 ${className}`}
    >
      {children}
    </svg>
  );
}

const isDark = () => document.documentElement.classList.contains("dark");

const CHANGE = "themechange";

let fadeTimer: ReturnType<typeof setTimeout> | undefined;

function setDark(dark: boolean) {
  const root = document.documentElement;
  // Fade the colors over (skipped for people who ask their device for less motion).
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("theme-fading");
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove("theme-fading"), THEME_FADE_MS + 100);
  }
  root.classList.toggle("dark", dark);
  const mode = dark ? "dark" : "light";
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Storage can be blocked (private mode); the cookie below may still work.
  }
  saveCookie(mode);
  window.dispatchEvent(new Event(CHANGE));
}

const RENEWED_KEY = "theme-renewed";
const RENEW_EVERY_MS = 30 * 24 * 60 * 60 * 1000;

/** Ask the server to (re)set the long-lasting cookie. Best effort: localStorage still has the choice. */
function saveCookie(mode: "dark" | "light") {
  fetch("/api/theme", { method: "POST", body: mode, keepalive: true })
    .then((response) => {
      if (response.ok) localStorage.setItem(RENEWED_KEY, String(Date.now()));
    })
    .catch(() => {});
}

/**
 * About once a month, renew the cookie of a saved choice, so it never runs out
 * for someone who keeps visiting. Also gives the cookie to choices saved
 * before cookies were used.
 */
function renewSavedChoice() {
  try {
    const mode = localStorage.getItem(THEME_KEY);
    if (mode !== "dark" && mode !== "light") return;
    if (Date.now() - Number(localStorage.getItem(RENEWED_KEY) ?? 0) > RENEW_EVERY_MS) saveCookie(mode);
  } catch {
    // Storage blocked: nothing saved to renew.
  }
}

/** Every toggle on the page updates together. */
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  return () => window.removeEventListener(CHANGE, onChange);
}
