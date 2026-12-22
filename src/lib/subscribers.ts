import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { FONT, LINK_COLOR } from "@/lib/email/render";
import { escapeHtml, sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/site-url";
import { createPublicClient } from "@/lib/supabase/public";
import { createSecretClient } from "@/lib/supabase/secret";

export type SignupSettings = { heading: string; text: string };

/** Used until the signup columns exist (see supabase/schema.sql). Same as the database defaults. */
export const DEFAULT_SIGNUP: SignupSettings = {
  heading: "Get new work by email",
  text: "A short email when I post new art or writing. Unsubscribe anytime.",
};

/** The home page signup box's heading and text (set in admin Emails). */
export async function getSignupSettings(): Promise<SignupSettings> {
  "use cache";
  cacheTag("settings");
  cacheLife("days");
  const { data, error } = await createPublicClient()
    .from("site_settings")
    .select("signup_heading, signup_text")
    .eq("id", 1)
    .maybeSingle();
  if (error || !data) return DEFAULT_SIGNUP;
  return { heading: data.signup_heading, text: data.signup_text };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isToken = (token: unknown): token is string => typeof token === "string" && UUID.test(token);

/** Confirmation emails to one address go out at most this often. */
const RESEND_AFTER_MS = 10 * 60 * 1000;
/** Confirmation links stop working after this long. */
const CONFIRM_VALID_MS = 7 * 24 * 60 * 60 * 1000;

type Subscriber = {
  id: string;
  email: string;
  first_name: string;
  status: "pending" | "confirmed" | "unsubscribed";
  token: string;
  confirm_sent_at: string | null;
};

/**
 * Signs someone up, or updates their sign-up if they try again. New and
 * unsubscribed addresses become "pending" and get a confirmation email; they're
 * only on the list once they click it. Already confirmed addresses are left
 * alone (and get no email), so this never reveals who is subscribed.
 */
export async function subscribe(input: { email: string; firstName: string; lastName: string }): Promise<{ error?: string }> {
  const supabase = createSecretClient();
  if (!supabase) return { error: "Signups aren't set up yet (SUPABASE_SECRET_KEY is missing)." };
  const email = input.email.toLowerCase();
  const names = { first_name: input.firstName, last_name: input.lastName };

  const { data: existing, error: readError } = await supabase
    .from("subscribers")
    .select("id, email, first_name, status, token, confirm_sent_at")
    .eq("email", email)
    .maybeSingle<Subscriber>();
  if (readError) return { error: readError.message };
  if (existing?.status === "confirmed") return {};

  let subscriber: Subscriber;
  if (existing) {
    const recentlySent = existing.confirm_sent_at && Date.now() - new Date(existing.confirm_sent_at).getTime() < RESEND_AFTER_MS;
    const { error } = await supabase.from("subscribers").update({ ...names, status: "pending" }).eq("id", existing.id);
    if (error) return { error: error.message };
    // Signing up twice in a row sends one email, not two.
    if (recentlySent) return {};
    subscriber = { ...existing, first_name: input.firstName };
  } else {
    const { data, error } = await supabase
      .from("subscribers")
      .insert({ email, ...names })
      .select("id, email, first_name, status, token, confirm_sent_at")
      .single<Subscriber>();
    if (error) return { error: error.message };
    subscriber = data;
  }

  const sent = await sendConfirmation(subscriber);
  if (sent.error) return sent;
  await supabase.from("subscribers").update({ confirm_sent_at: new Date().toISOString() }).eq("id", subscriber.id);
  return {};
}

function sendConfirmation(subscriber: Pick<Subscriber, "email" | "first_name" | "token">) {
  const link = `${siteUrl()}/subscribe/confirm?token=${subscriber.token}`;
  const site = new URL(siteUrl()).host;
  const name = subscriber.first_name;
  return sendEmail({
    to: subscriber.email,
    subject: "Please confirm your email",
    text: [
      `Hi ${name},`,
      "",
      `Thanks for signing up for emails from ${site}. Please confirm your address by opening this link:`,
      "",
      link,
      "",
      "If you didn't sign up, you can ignore this email and you won't hear from me.",
      "",
      "Uri",
    ].join("\n"),
    html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px 16px;background:#ffffff;color:#111111;font-family:${FONT};font-size:16px;line-height:1.5;letter-spacing:0.025em;overflow-wrap:break-word;">
  <div style="max-width:550px;margin:0;">
    <p style="margin:0 0 1.5em;">Hi ${escapeHtml(name)},</p>
    <p style="margin:0 0 1.5em;">Thanks for signing up for emails from ${escapeHtml(site)}. Please confirm your address:</p>
    <p style="margin:0 0 1.5em;"><a href="${link}" style="color:${LINK_COLOR};">Confirm my email</a></p>
    <p style="margin:0 0 1.5em;font-size:13px;line-height:1.5;color:#666666;">If you didn't sign up, you can ignore this email and you won't hear from me.</p>
    <p style="margin:0;">Uri</p>
  </div>
</body>
</html>`,
  });
}

/**
 * Confirms the subscriber with this link token. Already confirmed counts as
 * done; unsubscribed, unknown or expired links don't work.
 */
export async function confirmSubscriber(token: unknown): Promise<"confirmed" | "invalid"> {
  const supabase = createSecretClient();
  if (!supabase || !isToken(token)) return "invalid";
  const { data } = await supabase
    .from("subscribers")
    .select("id, status, confirm_sent_at")
    .eq("token", token)
    .maybeSingle<Pick<Subscriber, "id" | "status" | "confirm_sent_at">>();
  if (!data) return "invalid";
  if (data.status === "confirmed") return "confirmed";
  const expired = !data.confirm_sent_at || Date.now() - new Date(data.confirm_sent_at).getTime() > CONFIRM_VALID_MS;
  if (data.status !== "pending" || expired) return "invalid";
  const { error } = await supabase
    .from("subscribers")
    .update({ status: "confirmed", confirmed_at: new Date().toISOString(), unsubscribed_at: null })
    .eq("id", data.id);
  return error ? "invalid" : "confirmed";
}

/** The email address behind an unsubscribe link, if it's on the list (confirmed or pending). */
export async function subscriberForUnsubscribe(token: unknown): Promise<{ email: string; status: Subscriber["status"] } | null> {
  const supabase = createSecretClient();
  if (!supabase || !isToken(token)) return null;
  const { data } = await supabase.from("subscribers").select("email, status").eq("token", token).maybeSingle();
  return data;
}

/** Takes the subscriber with this link token off the list. True if the token was valid. */
export async function unsubscribe(token: unknown): Promise<boolean> {
  const supabase = createSecretClient();
  if (!supabase || !isToken(token)) return false;
  const { data, error } = await supabase
    .from("subscribers")
    .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
    .eq("token", token)
    .neq("status", "unsubscribed")
    .select("id");
  if (error) return false;
  // Already unsubscribed also counts as done.
  return data.length > 0 || (await subscriberForUnsubscribe(token)) !== null;
}

/**
 * Links and headers every email to subscribers must carry: a link to the
 * unsubscribe page for the email's footer, and the headers that make Gmail and
 * others show their own one-click "Unsubscribe" button (RFC 8058).
 */
export function unsubscribeLinks(token: string) {
  const base = siteUrl();
  return {
    pageUrl: `${base}/unsubscribe?token=${token}`,
    headers: {
      "List-Unsubscribe": `<${base}/api/unsubscribe?token=${token}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
