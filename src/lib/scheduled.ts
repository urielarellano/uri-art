import "server-only";
import { cacheLife } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Call inside a "use cache" function that shows posts: the saved result then
 * refreshes when the next scheduled post goes live (visitors can't read it
 * before; see the posts rules in supabase/schema.sql). The shortest cacheLife
 * of a function wins, so its usual one still applies otherwise.
 *
 * Like any refresh, the first visit after that time still gets the old page
 * while the new one is made in the background.
 */
export async function refreshAtNextScheduledPost(): Promise<void> {
  // Before the SQL has been run, the function is missing: nothing to wait for.
  const { data, error } = await createPublicClient().rpc("next_scheduled_post");
  if (error || !data) return;
  const seconds = Math.ceil((new Date(data as string).getTime() - Date.now()) / 1000);
  // At least a minute; and expire stays well over five minutes, so pages can still be prerendered.
  const revalidate = Math.max(60, seconds);
  cacheLife({ revalidate, expire: revalidate + 86400 });
}
