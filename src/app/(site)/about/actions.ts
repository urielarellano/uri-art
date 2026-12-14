"use server";

import { createPublicClient } from "@/lib/supabase/public";

export type ContactState = { ok?: boolean; error?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Saves a contact message for the admin inbox. Visitors can only add messages,
 * never read them (Row Level Security). Two cheap spam filters: a hidden field
 * bots tend to fill in, and a minimum time between page load and sending.
 */
export async function sendMessage(_prev: ContactState, formData: FormData): Promise<ContactState> {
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

  const { error } = await createPublicClient().from("messages").insert({ name, email, body });
  if (error) return { error: "Something went wrong sending that. Please try again later." };
  return { ok: true };
}
