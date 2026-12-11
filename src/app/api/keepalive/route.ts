import { createPublicClient } from "@/lib/supabase/public";

/**
 * Called once a day by Vercel Cron (see vercel.json) so the free Supabase
 * project never looks inactive and never gets paused.
 */
export async function GET(request: Request) {
  // Reading the header also makes this route run per request (not prerendered).
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { error } = await createPublicClient().from("current_note").select("id").limit(1);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, at: new Date().toISOString() });
}
