import { confirmSubscriber } from "@/lib/subscribers";

/**
 * The link in the confirmation email. Confirms, then shows the result page
 * (a plain page, so it can be pre-built and cached).
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const result = await confirmSubscriber(token);
  return Response.redirect(new URL(result === "confirmed" ? "/subscribe/confirmed" : "/subscribe/invalid", request.url), 303);
}
