"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { endSession, startSession } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { bump, clear } from "@/lib/limits";
import { dummyHash, hashPassword, verifyPassword } from "@/lib/password";
import { redeemResetToken, resetThrottled, sendPasswordReset } from "@/lib/password-reset";
import { fieldErrors, forgotPasswordSchema, loginSchema, resetPasswordSchema, signupSchema } from "@/lib/validation";

export type ForgotPasswordState = { errors?: Record<string, string>; values?: { email?: string }; sent?: boolean };
export type ResetPasswordState = { errors?: Record<string, string>; done?: boolean };
export type AuthFormState = { errors?: Record<string, string>; values?: { name?: string; email?: string } };

const MAX_LOGIN_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;
const EXPIRED_LINK = "This link has expired or was already used. Request a new one.";
const loginWindow = () => `w${Math.floor(Date.now() / WINDOW_MS)}`;

export async function signUp(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const values = { name: raw.name, email: raw.email };
  if (process.env.DISABLE_SIGNUPS === "true") {
    return { errors: { form: "New accounts are closed on this deployment." }, values };
  }
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { name, email, password } = parsed.data;

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing) return { errors: { email: "An account with this email already exists. Sign in instead." }, values };

  const id = newId();
  try {
    await db.insert(users).values({ id, name, email, passwordHash: await hashPassword(password) });
  } catch {
    // Lost a race with another sign-up for the same email (unique index).
    return { errors: { email: "An account with this email already exists. Sign in instead." }, values };
  }
  await startSession(id);
  redirect("/app");
}

export async function logIn(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = { email: String(formData.get("email") ?? ""), password: String(formData.get("password") ?? "") };
  const values = { email: raw.email };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { email, password } = parsed.data;

  const key = `login:${email}`;
  const window = loginWindow();
  if ((await bump(key, window)) > MAX_LOGIN_ATTEMPTS) {
    return { errors: { form: "Too many attempts. Wait a few minutes and try again." }, values };
  }

  const [user] = await db.select().from(users).where(eq(users.email, email));
  // Verify against a throwaway hash when the email is unknown, so the
  // response time doesn't reveal which emails have accounts.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !valid) return { errors: { form: "That email and password don't match." }, values };

  await clear(key, window);
  await startSession(user.id);
  redirect("/app");
}

export async function logOut(): Promise<void> {
  await endSession();
  redirect("/");
}

export async function requestPasswordReset(_previous: ForgotPasswordState, formData: FormData): Promise<ForgotPasswordState> {
  const raw = { email: String(formData.get("email") ?? "") };
  const parsed = forgotPasswordSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  const { email } = parsed.data;

  // On Vercel the first entry is the caller's address, set by the platform.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  if (await resetThrottled(email, ip)) {
    return { errors: { form: "Too many requests. Wait a few minutes and try again." }, values: raw };
  }

  // The lookup and the email happen after the response has gone out, so
  // neither the answer nor how long it takes says whether the account exists.
  after(() =>
    sendPasswordReset(email).catch((error) => {
      console.error("Password reset email failed", error);
    }),
  );
  return { sent: true };
}

export async function resetPassword(_previous: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const parsed = resetPasswordSchema.safeParse({
    token: String(formData.get("token") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return { errors: errors.token ? { form: EXPIRED_LINK } : errors };
  }
  const account = await redeemResetToken(parsed.data.token, parsed.data.password);
  if (!account) return { errors: { form: EXPIRED_LINK } };
  // Earlier failed guesses shouldn't lock out someone who just proved they own the account.
  await clear(`login:${account.email}`, loginWindow());
  return { done: true };
}
