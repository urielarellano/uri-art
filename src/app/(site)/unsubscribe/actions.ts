"use server";

import { unsubscribe } from "@/lib/subscribers";

export type UnsubscribeState = { done?: boolean; error?: string };

export async function confirmUnsubscribe(token: string): Promise<UnsubscribeState> {
  return (await unsubscribe(token)) ? { done: true } : { error: "That link doesn't work. Please try the link in your latest email." };
}
