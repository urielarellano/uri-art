import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

/**
 * Supabase client acting as the logged-in user (reads the session cookie).
 * Use in admin pages and Server Actions. Reading cookies makes a component
 * dynamic, so render it inside <Suspense>.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase checks session expiry with Date.now(). io() marks what follows as
  // request-time work, so Next.js doesn't flag it while prerendering.
  await io();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
