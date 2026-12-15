import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createSecretClient } from "@/lib/supabase/secret";

/** The field Cloudflare's Turnstile widget adds to the form it sits in. */
export const TURNSTILE_FIELD = "cf-turnstile-response";

/** The visitor's network address, as Vercel passes it on. */
export async function visitorIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

/**
 * Asks Cloudflare whether the form's Turnstile check passed
 * (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
 * Without TURNSTILE_SECRET_KEY (e.g. before it's set up) there's no check, so
 * everything passes; the other spam filters still apply.
 */
export async function passedTurnstile(formData: FormData, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  const token = String(formData.get(TURNSTILE_FIELD) ?? "");
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
    });
    const result = (await res.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    // Cloudflare unreachable: let it through rather than block real people.
    return true;
  }
}

/**
 * True if this network address already sent this form `limit` times in the
 * last hour; otherwise records this send. Only a one-way hash of the address
 * is stored, and entries older than a day are removed. Without the secret key
 * or the form_events table, there's no limit.
 */
export async function overHourlyLimit(form: "contact" | "signup", limit: number, ip: string | null): Promise<boolean> {
  const supabase = createSecretClient();
  if (!supabase || !ip) return false;
  const ipHash = createHash("sha256").update(ip).digest("hex");
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  await supabase.from("form_events").delete().lt("at", dayAgo);
  const { count, error } = await supabase
    .from("form_events")
    .select("*", { count: "exact", head: true })
    .eq("form", form)
    .eq("ip_hash", ipHash)
    .gte("at", hourAgo);
  if (error) return false;
  if ((count ?? 0) >= limit) return true;
  await supabase.from("form_events").insert({ form, ip_hash: ipHash });
  return false;
}
