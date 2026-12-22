import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));

import { streakFrom, utcDay } from "./limits";
import { hashPassword, verifyPassword } from "./password";
import { countdownLabel, daysUntil, percent, relativeTime, shortDate, truncate } from "./utils";
import { chatMessageSchema, dedupeItems, itemKey, newSessionSchema, signupSchema, tutorSchema } from "./validation";

describe("passwords", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(stored.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyPassword("correct horse batterz", stored)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same password")).not.toBe(await hashPassword("same password"));
  });

  it("never matches a malformed record", async () => {
    expect(await verifyPassword("anything", "")).toBe(false);
    expect(await verifyPassword("anything", "plaintext")).toBe(false);
    expect(await verifyPassword("anything", "scrypt$nope$8$1$c2FsdA$aGFzaA")).toBe(false);
  });
});

describe("dates", () => {
  const now = new Date("2026-03-01T23:30:00Z");

  it("counts whole UTC days to a date", () => {
    expect(daysUntil("2026-03-01", now)).toBe(0);
    expect(daysUntil("2026-03-11", now)).toBe(10);
    expect(daysUntil("2026-02-27", now)).toBe(-2);
    expect(daysUntil("next week", now)).toBeNull();
  });

  it("labels a countdown the way a person would", () => {
    expect([0, 1, 5, 21, 90, -1, -3].map(countdownLabel)).toEqual(["today", "tomorrow", "in 5 days", "in 3 weeks", "in 3 months", "yesterday", "3 days ago"]);
  });

  it("formats dates without drifting across time zones", () => {
    expect(shortDate("2026-03-01")).toBe("Mar 1");
    expect(shortDate("not a date")).toBe("");
    expect(relativeTime(now.getTime() - 30_000, now.getTime())).toBe("just now");
    expect(relativeTime(now.getTime() - 3 * 3_600_000, now.getTime())).toBe("3h ago");
  });

  it("counts a streak of consecutive study days", () => {
    const days = new Set(["2026-03-01", "2026-02-28", "2026-02-27", "2026-02-25"]);
    expect(utcDay(now)).toBe("2026-03-01");
    expect(streakFrom(days, now)).toBe(3);
    // Not studied yet today: yesterday's streak still stands.
    expect(streakFrom(days, new Date("2026-03-02T08:00:00Z"))).toBe(3);
    expect(streakFrom(days, new Date("2026-03-03T08:00:00Z"))).toBe(0);
    expect(streakFrom(new Set(), now)).toBe(0);
  });
});

describe("small helpers", () => {
  it("computes percentages only when there is something to count", () => {
    expect(percent(9, 11)).toBe(82);
    expect(percent(0, 0)).toBeNull();
  });

  it("truncates with an ellipsis", () => {
    expect(truncate("Integration by parts", 12)).toBe("Integration…");
    expect(truncate("short", 12)).toBe("short");
  });
});

describe("validation", () => {
  it("treats profile items as the same regardless of case and spacing", () => {
    expect(itemKey("  Sign   Errors ")).toBe(itemKey("sign errors"));
    const items = [
      { id: "1", text: "Sign errors", source: "you" as const, addedAt: 1 },
      { id: "2", text: "sign  errors", source: "tutor" as const, addedAt: 2 },
      { id: "3", text: "Limits", source: "you" as const, addedAt: 3 },
    ];
    expect(dedupeItems(items).map((item) => item.id)).toEqual(["1", "3"]);
  });

  it("checks sign-up details", () => {
    expect(signupSchema.safeParse({ name: "Ada", email: "ADA@Example.com ", password: "long enough pw" }).success).toBe(true);
    expect(signupSchema.safeParse({ name: "Ada", email: "ada@example.com", password: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ name: "Ada", email: "not-an-email", password: "long enough pw" }).success).toBe(false);
  });

  it("only accepts known tutor options", () => {
    const base = { name: "Newton", subject: "Calculus", course: "", level: "", icon: "sigma", color: "ultramarine", style: "strict", strictness: "exact", instructions: "" };
    expect(tutorSchema.safeParse(base).success).toBe(true);
    expect(tutorSchema.safeParse({ ...base, color: "chartreuse" }).success).toBe(false);
    expect(tutorSchema.safeParse({ ...base, name: "" }).success).toBe(false);
  });

  it("bounds session topics and chat messages", () => {
    expect(newSessionSchema.safeParse({ mode: "mastery", topic: "Limits" }).success).toBe(true);
    expect(newSessionSchema.safeParse({ mode: "cram", topic: "Limits" }).success).toBe(false);
    expect(chatMessageSchema.safeParse({}).success).toBe(true);
    expect(chatMessageSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(chatMessageSchema.safeParse({ text: "x".repeat(4001) }).success).toBe(false);
  });
});
