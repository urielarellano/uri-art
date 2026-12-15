"use server";

import { overHourlyLimit, passedTurnstile, visitorIp } from "@/lib/spam";
import { createPublicClient } from "@/lib/supabase/public";

/** `sent` counts sends, so the form can give the spam check a fresh start after each one. */
export type ContactState = { ok?: boolean; error?: string; sent?: number };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Saves a contact message for the admin inbox. Visitors can only add messages,
 * never read them (Row Level Security). Spam filters: a hidden field bots tend
 * to fill in, a minimum time between page load and sending, Cloudflare
 * Turnstile, and at most 5 messages an hour from one network address.
 */
export async function sendMessage(prev: ContactState, formData: FormData): Promise<ContactState> {
  const sent = (prev.sent ?? 0) + 1;
  const result = await check(formData);
  return { ...result, sent };
}

async function check(formData: FormData): Promise<ContactState> {
  const name = String(formData.get("name") ?? "").trim().slice(0, 200);
  const email = String(formData.get("email") ?? "").trim().slice(0, 320);
  const body = String(formData.get("message") ?? "").trim();
  const honeypot = String(formData.get("website") ?? "");
  const startedAt = Number(formData.get("started_at") ?? 0);

  // Looks like a bot: act as if it worked, save nothing.
  if (honeypot || !startedAt || Date.now() - startedAt < 3000) return { ok: true };

  if (!name) return { error: "Please enter your name." };
  if (!EMAIL.test(email)) return { error: "Please enter a valid email so I can write back." };
  if (!body) return { error: "Please write a message." };
  if (body.length > 5000) return { error: "That message is a bit long (5,000 characters max)." };

  const ip = await visitorIp();
  if (!(await passedTurnstile(formData, ip))) {
    return { error: "The spam check didn't go through. Please wait a moment and try again." };
  }
  if (await overHourlyLimit("contact", 5, ip)) {
    return { error: "That's a lot of messages from your connection. Please try again in an hour." };
  }

  const { error } = await createPublicClient().from("messages").insert({ name, email, body });
  if (error) return { error: "Something went wrong sending that. Please try again later." };
  return { ok: true };
}
