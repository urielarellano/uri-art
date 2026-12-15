import { unsubscribe } from "@/lib/subscribers";

/**
 * One-click unsubscribe (RFC 8058): Gmail, Apple Mail and others show their
 * own "Unsubscribe" button for emails with a List-Unsubscribe header, and
 * press it by POSTing here. The link in the email's footer goes to the
 * /unsubscribe page instead, which asks first.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const ok = await unsubscribe(token);
  return new Response(ok ? "Unsubscribed." : "Unknown link.", { status: ok ? 200 : 404 });
}
