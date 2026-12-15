import "server-only";

/** Who emails come from. Replies go to this address too (it forwards to my inbox). */
export const EMAIL_FROM = process.env.EMAIL_FROM || "Uri <uri@urielarellano.com>";

export type Email = {
  to: string;
  subject: string;
  html: string;
  /** Plain-text version, for email apps that don't show HTML (and spam filters like having one). */
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
};

/**
 * Sends one email through Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Needs RESEND_API_KEY. Returns an error message instead of throwing.
 */
export async function sendEmail(email: Email): Promise<{ error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { error: "RESEND_API_KEY isn't set." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        reply_to: email.replyTo,
        headers: email.headers,
      }),
    });
    if (res.ok) return {};
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return { error: body?.message ?? `Resend answered ${res.status}.` };
  } catch {
    return { error: "Couldn't reach Resend." };
  }
}

/** Escapes text for use inside an email's HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
