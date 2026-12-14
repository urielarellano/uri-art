import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Makes sure someone is logged in, or sends them to /login. Returns a Supabase
 * client acting as that user. Row Level Security still decides what the user
 * may change (only rows in the admins table count as admin).
 */
export async function requireAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect("/login");
  return { supabase, userId: data.claims.sub as string, email: data.claims.email as string | undefined };
}

/** Like requireAdmin, but returns null instead of leaving the page. For background saves. */
export async function getAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  return error || !data?.claims ? null : { supabase };
}
