"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";

export type ActionState = { error?: string; message?: string };

/** The home page signup box's heading and text. */
export async function saveSignupText(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const heading = String(formData.get("heading") ?? "").trim();
  const text = String(formData.get("text") ?? "").trim();
  if (!heading) return { error: "The heading can't be empty." };
  if (heading.length > 200) return { error: "The heading is too long (200 characters max)." };
  if (text.length > 1000) return { error: "The text is too long (1,000 characters max)." };
  const { error } = await supabase
    .from("site_settings")
    .update({ signup_heading: heading, signup_text: text, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) {
    if (error.code === "PGRST204" || error.code === "42703") {
      return { error: "Not set up yet: run supabase/2026-12-email-signup.sql in the Supabase SQL editor first." };
    }
    return { error: error.message };
  }
  updateTag("settings");
  return { message: "Saved." };
}

/** Removes someone from the list completely (unlike unsubscribing, nothing is kept). */
export async function deleteSubscriber(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("subscribers").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/emails");
}
