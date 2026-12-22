import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * The logged-in user, checked once per request: an admin page is several
 * sections that each ask, and they all share this one check instead of
 * repeating it.
 */
const session = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  return { supabase, claims: error ? null : (data?.claims ?? null) };
});

/**
 * Makes sure someone is logged in, or sends them to /login. Returns a Supabase
 * client acting as that user. Row Level Security still decides what the user
 * may change (only rows in the admins table count as admin).
 */
export async function requireAdmin() {
  const { supabase, claims } = await session();
  if (!claims) redirect("/login");
  return { supabase, userId: claims.sub as string, email: claims.email as string | undefined };
}

/** Like requireAdmin, but returns null instead of leaving the page. For background saves. */
export async function getAdmin() {
  const { supabase, claims } = await session();
  return claims ? { supabase } : null;
}
