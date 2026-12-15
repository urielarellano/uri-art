import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";

/**
 * Supabase client with the secret key: it skips Row Level Security, so it can
 * read and change anything. Server only, and only for what visitors trigger
 * but must not do themselves through the public key: signing up, confirming,
 * unsubscribing, spam limits. Returns null if SUPABASE_SECRET_KEY isn't set.
 */
export function createSecretClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createSupabaseClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
