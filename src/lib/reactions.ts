import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

/** The emojis visitors can react with, as set in the admin. Empty turns reactions off. */
export async function getReactionEmojis(): Promise<string[]> {
  "use cache";
  cacheTag("settings");
  cacheLife("days");

  const { data, error } = await createPublicClient().from("site_settings").select("reaction_emojis").eq("id", 1).maybeSingle();
  // Without the site_settings table (see supabase/schema.sql), there are simply no reactions.
  if (error || !data) return [];
  return data.reaction_emojis ?? [];
}
