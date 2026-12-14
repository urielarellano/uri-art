import { getSurprisePool } from "@/lib/surprise";

/**
 * A random published artwork or post: `{ href }`, or `{ href: null }` if there's
 * nothing (else). `?not=/art/x` leaves out the page the visitor is on.
 */
export async function GET(request: Request) {
  const not = new URL(request.url).searchParams.get("not");
  const pool = (await getSurprisePool()).filter((href) => href !== not);
  const href = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  return Response.json({ href }, { headers: { "Cache-Control": "no-store" } });
}
