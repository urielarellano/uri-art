import { THEME_COOKIE_MAX_AGE, THEME_KEY } from "@/lib/theme";

/**
 * Saves the light/dark choice as a cookie set by the server. Browsers keep
 * those much longer than what page scripts save: Safari deletes script-saved
 * data after 7 days away from a site, but not this. 400 days is the longest
 * Chrome allows; the toggle renews it now and then (see theme-toggle.tsx).
 */
export async function POST(request: Request) {
  const mode = await request.text();
  if (mode !== "dark" && mode !== "light") return new Response("Expected dark or light", { status: 400 });
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": `${THEME_KEY}=${mode}; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax${secure}` },
  });
}
