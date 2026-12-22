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
export type SendResult = {
  error?: string;
  /** The error may go away by itself (Resend busy or unreachable): worth trying again later. */
  transient?: boolean;
};

const resendBody = (email: Email) => ({
  from: EMAIL_FROM,
  to: [email.to],
  subject: email.subject,
  html: email.html,
  text: email.text,
  reply_to: email.replyTo,
  headers: email.headers,
});

async function resendPost(path: string, body: unknown): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { error: "RESEND_API_KEY isn't set." };
  try {
    const res = await fetch(`https://api.resend.com${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return {};
    const answer = (await res.json().catch(() => null)) as { message?: string } | null;
    return {
      error: answer?.message ?? `Resend answered ${res.status}.`,
      transient: res.status === 429 || res.status >= 500,
    };
  } catch {
    return { error: "Couldn't reach Resend.", transient: true };
  }
}

export function sendEmail(email: Email): Promise<SendResult> {
  return resendPost("/emails", resendBody(email));
}

/**
 * Sends up to 100 different emails in one request (https://resend.com/docs/api-reference/emails/send-batch-emails).
 * All or nothing: if one address is rejected the whole batch is, so callers fall back to sendEmail one by one.
 */
export function sendEmailBatch(emails: Email[]): Promise<SendResult> {
  return resendPost("/emails/batch", emails.map(resendBody));
}

/** Escapes text for use inside an email's HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
