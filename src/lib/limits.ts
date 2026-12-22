import "server-only";
import { and, eq, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { counters } from "@/db/schema";

export function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Atomically adds one to a fixed-window counter and returns the new total. */
export async function bump(key: string, window: string): Promise<number> {
  const [row] = await db
    .insert(counters)
    .values({ key, window, count: 1 })
    .onConflictDoUpdate({ target: [counters.key, counters.window], set: { count: sql`${counters.count} + 1` } })
    .returning({ count: counters.count });
  return row?.count ?? 1;
}

export async function peek(key: string, window: string): Promise<number> {
  const [row] = await db
    .select({ count: counters.count })
    .from(counters)
    .where(and(eq(counters.key, key), eq(counters.window, window)));
  return row?.count ?? 0;
}

export async function clear(key: string, window: string): Promise<void> {
  await db.delete(counters).where(and(eq(counters.key, key), eq(counters.window, window)));
}

export function dailyMessageLimit(): number {
  const parsed = Number(process.env.DAILY_MESSAGE_LIMIT);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 150;
}

export const messageKey = (userId: string) => `msg:${userId}`;

/** UTC days on which the user sent at least one message. */
export async function activeDays(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ window: counters.window })
    .from(counters)
    .where(and(eq(counters.key, messageKey(userId)), like(counters.window, "____-__-__")));
  return new Set(rows.map((row) => row.window));
}

/** Consecutive active days ending today, or yesterday if today hasn't started yet. */
export function streakFrom(days: Set<string>, today = new Date()): number {
  const cursor = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  if (!days.has(utcDay(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (days.has(utcDay(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
