/**
 * Light or dark mode. The choice is kept in this browser twice: localStorage
 * (instant) and a cookie set by the server (lasts longer; see
 * app/api/theme/route.ts). With no choice yet, it follows the device's
 * setting. Dark mode is the `dark` class on <html>; the colors are in globals.css.
 */
export const THEME_KEY = "theme";

/** 400 days, the longest a cookie may last in Chrome. */
export const THEME_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

/**
 * Runs in <head> before the page is painted, so a dark page never flashes
 * light first. localStorage first, then the cookie (if Safari cleared
 * localStorage), then the device's setting.
 */
export const THEME_SCRIPT = `try{var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(!t){var m=document.cookie.match(/(?:^|; )${THEME_KEY}=(dark|light)/);t=m&&m[1]}if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

/** How long colors take to change when switching modes (see .theme-fading in globals.css). */
export const THEME_FADE_MS = 400;
