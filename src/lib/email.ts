import "server-only";

export type Email = { to: string; subject: string; text: string; html: string };

/** sent: handed to Resend. logged: printed locally instead. skipped: production without a key. */
export type SendResult = "sent" | "logged" | "skipped";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
// Resend's shared test sender. It only delivers to the address that owns the
// Resend account; set EMAIL_FROM to an address on a verified domain to reach everyone.
const DEFAULT_FROM = "Lyceum <onboarding@resend.dev>";

/**
 * The public origin of this deployment, for links in emails. Never taken from
 * the request's Host header, which the sender of the request controls.
 */
export function appUrl(): string {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      : process.env.VERCEL_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}

/**
 * Sends one email through Resend. Without RESEND_API_KEY nothing is sent: in
 * development the message is printed to the terminal so the flow can still be
 * followed, and in production it is dropped (links don't belong in server logs).
 */
export async function sendEmail(email: Email): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      console.warn(`Email to ${email.to} not sent: RESEND_API_KEY is not set.`);
      return "skipped";
    }
    console.log(`\n── Email (not sent: RESEND_API_KEY is not set) ──\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return "logged";
  }
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM?.trim() || DEFAULT_FROM,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Resend rejected the email (${response.status}): ${detail}`);
  }
  return "sent";
}
