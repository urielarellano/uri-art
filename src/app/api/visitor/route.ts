import { THEME_COOKIE_MAX_AGE } from "@/lib/theme";
import { VISITOR_KEY } from "@/lib/visitor";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sets the visitor's random id as a cookie from the server, which browsers
 * keep far longer than script-saved data (see lib/visitor.ts). Renews the
 * given id, or makes a new one.
 */
export async function POST(request: Request) {
  const given = (await request.text()).trim();
  const id = UUID.test(given) ? given.toLowerCase() : crypto.randomUUID();
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return Response.json(
    { id },
    { headers: { "Set-Cookie": `${VISITOR_KEY}=${id}; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax${secure}` } },
  );
}
