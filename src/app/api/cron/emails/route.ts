import { processEmailQueue } from "@/lib/email/queue";

/**
 * Called every 5 minutes by Supabase (pg_cron, see supabase/2026-12-email-cron.sql)
 * to send scheduled emails and carry on with ones still going out.
 */
export async function GET(request: Request) {
  return run(request);
}
export async function POST(request: Request) {
  return run(request);
}

async function run(request: Request) {
  // Reading the header also makes this route run per request (not prerendered).
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await processEmailQueue();
  return Response.json("error" in result ? { ok: false, ...result } : { ok: true, ...result }, {
    status: "error" in result ? 500 : 200,
  });
}

export const maxDuration = 60;
