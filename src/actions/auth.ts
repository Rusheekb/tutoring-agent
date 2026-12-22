"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { endSession, startSession } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { bump, clear } from "@/lib/limits";
import { dummyHash, hashPassword, verifyPassword } from "@/lib/password";
import { fieldErrors, loginSchema, signupSchema } from "@/lib/validation";

export type AuthFormState = { errors?: Record<string, string>; values?: { name?: string; email?: string } };

const MAX_LOGIN_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;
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
