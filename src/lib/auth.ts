import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, users } from "@/db/schema";

const COOKIE = "lyceum_session";
const THIRTY_DAYS = 1000 * 60 * 60 * 24 * 30;

export type CurrentUser = { id: string; name: string; email: string };

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

/** Starts a login session. Only callable from a Server Action or Route Handler. */
export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + THIRTY_DAYS);
  await db.insert(authSessions).values({ id: digest(token), userId, expiresAt });
  // Opportunistic cleanup; expired rows are never honoured either way.
  await db.delete(authSessions).where(lt(authSessions.expiresAt, new Date()));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.delete(authSessions).where(eq(authSessions.id, digest(token)));
  store.delete(COOKIE);
}

/** The signed-in user, or null. Deduplicated within a request. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  // Everything about a signed-in user is read at request time: it depends on the clock and the database, never on a prerender.
  await io();
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .where(and(eq(authSessions.id, digest(token)), gt(authSessions.expiresAt, new Date())));
  return row ?? null;
});

/** The signed-in user; sends everyone else to the login page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}
