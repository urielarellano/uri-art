"use server";

import { overHourlyLimit, passedTurnstile, visitorIp } from "@/lib/spam";
import { subscribe } from "@/lib/subscribers";

/** `sent` counts sends, so the form can give the spam check a fresh start after each one. */
export type SignupState = { ok?: boolean; error?: string; sent?: number };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The home page's email signup. Spam filters: a hidden field bots fill in, a
 * minimum time on the page, Cloudflare Turnstile, and at most 5 signups an hour
 * from one network address.
 */
export async function signUp(prev: SignupState, formData: FormData): Promise<SignupState> {
  const sent = (prev.sent ?? 0) + 1;
  const firstName = String(formData.get("first_name") ?? "").trim().slice(0, 100);
  const lastName = String(formData.get("last_name") ?? "").trim().slice(0, 100);
  const email = String(formData.get("email") ?? "").trim().slice(0, 320);
  const honeypot = String(formData.get("website") ?? "");
  const startedAt = Number(formData.get("started_at") ?? 0);

  // Looks like a bot: act as if it worked, do nothing.
  if (honeypot || !startedAt || Date.now() - startedAt < 2000) return { ok: true, sent };

  if (!firstName) return { error: "Please enter your first name.", sent };
  if (!EMAIL.test(email)) return { error: "Please enter a valid email address.", sent };

  const ip = await visitorIp();
  if (!(await passedTurnstile(formData, ip))) {
    return { error: "The spam check didn't go through. Please wait a moment and try again.", sent };
  }
  if (await overHourlyLimit("signup", 5, ip)) {
    return { error: "Too many signups from your connection. Please try again in an hour.", sent };
  }

  const result = await subscribe({ email, firstName, lastName });
  if (result.error) {
    console.error("Signup failed:", result.error);
    return { error: "Something went wrong signing you up. Please try again later.", sent };
  }
  return { ok: true, sent };
}
