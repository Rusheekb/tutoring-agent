import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, passwordResetTokens, users } from "@/db/schema";
import { appUrl, sendEmail, type Email } from "@/lib/email";
import { bump } from "@/lib/limits";
import { hashPassword } from "@/lib/password";

export const RESET_TTL_MS = 30 * 60 * 1000;
export const RESET_TTL_MINUTES = RESET_TTL_MS / 60_000;

const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const MAX_RESETS_PER_EMAIL = 3;
export const MAX_RESETS_PER_IP = 10;

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Counts this request against the address and the caller, and says whether
 * either has asked too often. Counted for every address, whether or not it
 * has an account, so the answer reveals nothing about who is registered.
 */
export async function resetThrottled(email: string, ip: string | null, now = new Date()): Promise<boolean> {
  const window = `w${Math.floor(now.getTime() / THROTTLE_WINDOW_MS)}`;
  const [byEmail, byIp] = await Promise.all([
    bump(`reset:${email}`, window),
    ip ? bump(`reset-ip:${ip}`, window) : 0,
  ]);
  return byEmail > MAX_RESETS_PER_EMAIL || byIp > MAX_RESETS_PER_IP;
}

/** Creates the one live reset token for a user and returns it. Only its hash is stored. */
export async function issueResetToken(userId: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.batch([
    // A new link replaces any earlier one, and expired rows are swept along the way.
    db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId)),
    db.delete(passwordResetTokens).where(lt(passwordResetTokens.expiresAt, now)),
    db.insert(passwordResetTokens).values({ id: digest(token), userId, expiresAt: new Date(now.getTime() + RESET_TTL_MS) }),
  ]);
  return token;
}

/** Whether a token could still be redeemed. Does not use it up. */
export async function resetTokenIsLive(token: string, now = new Date()): Promise<boolean> {
  if (!token) return false;
  const [row] = await db
    .select({ id: passwordResetTokens.id })
    .from(passwordResetTokens)
    .where(and(eq(passwordResetTokens.id, digest(token)), gt(passwordResetTokens.expiresAt, now)));
  return Boolean(row);
}

/**
 * Sets a new password in exchange for a live token. The token is claimed by
 * deleting it, so of two simultaneous attempts only one can succeed. Every
 * login session of that user ends: whoever knew the old password is signed out.
 * Returns the account's email, or null when the token is unknown, expired or used.
 */
export async function redeemResetToken(token: string, newPassword: string, now = new Date()): Promise<{ email: string } | null> {
  // Checked first so a bogus token doesn't buy an expensive password hash.
  if (!(await resetTokenIsLive(token, now))) return null;
  const passwordHash = await hashPassword(newPassword);
  const [claimed] = await db
    .delete(passwordResetTokens)
    .where(and(eq(passwordResetTokens.id, digest(token)), gt(passwordResetTokens.expiresAt, now)))
    .returning({ userId: passwordResetTokens.userId });
  if (!claimed) return null;
  const [, , updated] = await db.batch([
    db.delete(authSessions).where(eq(authSessions.userId, claimed.userId)),
    db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, claimed.userId)),
    db.update(users).set({ passwordHash }).where(eq(users.id, claimed.userId)).returning({ email: users.email }),
  ]);
  return updated[0] ?? null;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);

export function resetEmail(to: string, name: string, link: string): Email {
  const greeting = `Hi ${name.trim().split(/\s+/)[0] || "there"},`;
  const lines = [
    "Someone asked to reset the password for your Lyceum account. If that was you, choose a new password here:",
    `This link works once and expires in ${RESET_TTL_MINUTES} minutes.`,
    "If you didn't ask for this, you can ignore this email. Your password stays the same.",
  ];
  return {
    to,
    subject: "Reset your Lyceum password",
    text: [greeting, lines[0], link, lines[1], lines[2]].join("\n\n"),
    html: [
      `<p>${escapeHtml(greeting)}</p>`,
      `<p>${lines[0]}</p>`,
      `<p><a href="${escapeHtml(link)}">Choose a new password</a></p>`,
      `<p>${lines[1]}</p>`,
      `<p>${lines[2]}</p>`,
    ].join("\n"),
  };
}

/**
 * Emails a reset link if the address has an account, and quietly does nothing
 * otherwise. Callers must not tell the two cases apart to the person asking.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  const [user] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.email, email));
  if (!user) return;
  const token = await issueResetToken(user.id);
  await sendEmail(resetEmail(email, user.name, `${appUrl()}/reset-password?token=${token}`));
}
