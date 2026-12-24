import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A real SQLite file with the real migrations: these tests are about what ends up in the database.
const scratch = vi.hoisted(() => ({ dir: "" }));
vi.mock("@/db", async () => {
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const schema = await import("@/db/schema");
  scratch.dir = mkdtempSync(path.join(tmpdir(), "lyceum-test-"));
  const db = drizzle(createClient({ url: `file:${path.join(scratch.dir, "test.db")}` }), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db, schema };
});

import { db } from "@/db";
import { authSessions, counters, passwordResetTokens, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "./password";
import {
  MAX_RESETS_PER_EMAIL,
  MAX_RESETS_PER_IP,
  RESET_TTL_MS,
  issueResetToken,
  redeemResetToken,
  resetEmail,
  resetThrottled,
  resetTokenIsLive,
  sendPasswordReset,
} from "./password-reset";

const ADA = { id: "user-ada", name: "Ada Lovelace", email: "ada@example.com" };
const OLD_PASSWORD = "old password 123";

beforeEach(async () => {
  await db.delete(users);
  await db.delete(counters);
  await db.insert(users).values({ ...ADA, passwordHash: await hashPassword(OLD_PASSWORD) });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

afterAll(() => {
  rmSync(scratch.dir, { recursive: true, force: true });
});

const storedHash = async () => (await db.select().from(users).where(eq(users.id, ADA.id)))[0]!.passwordHash;

describe("reset tokens", () => {
  it("stores only a hash of the token", async () => {
    const token = await issueResetToken(ADA.id);
    const rows = await db.select().from(passwordResetTokens);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("sets the new password and signs out every session", async () => {
    await db.insert(authSessions).values({ id: "session-1", userId: ADA.id, expiresAt: new Date(Date.now() + 60_000) });
    const token = await issueResetToken(ADA.id);

    expect(await redeemResetToken(token, "brand new password")).toEqual({ email: ADA.email });

    const hash = await storedHash();
    expect(await verifyPassword("brand new password", hash)).toBe(true);
    expect(await verifyPassword(OLD_PASSWORD, hash)).toBe(false);
    expect(await db.select().from(authSessions)).toHaveLength(0);
  });

  it("works only once", async () => {
    const token = await issueResetToken(ADA.id);
    expect(await redeemResetToken(token, "first new password")).not.toBeNull();

    expect(await resetTokenIsLive(token)).toBe(false);
    expect(await redeemResetToken(token, "second new password")).toBeNull();
    expect(await verifyPassword("first new password", await storedHash())).toBe(true);
  });

  it("lets only one of two simultaneous attempts through", async () => {
    const token = await issueResetToken(ADA.id);
    const results = await Promise.all([redeemResetToken(token, "password one"), redeemResetToken(token, "password two")]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("expires", async () => {
    const issued = new Date("2026-03-01T12:00:00Z");
    const token = await issueResetToken(ADA.id, issued);
    const justBefore = new Date(issued.getTime() + RESET_TTL_MS - 1000);
    const justAfter = new Date(issued.getTime() + RESET_TTL_MS + 1000);

    expect(await resetTokenIsLive(token, justBefore)).toBe(true);
    expect(await resetTokenIsLive(token, justAfter)).toBe(false);
    expect(await redeemResetToken(token, "too late password", justAfter)).toBeNull();
    expect(await verifyPassword(OLD_PASSWORD, await storedHash())).toBe(true);
  });

  it("cancels the earlier link when a new one is issued", async () => {
    const first = await issueResetToken(ADA.id);
    const second = await issueResetToken(ADA.id);

    expect(await resetTokenIsLive(first)).toBe(false);
    expect(await resetTokenIsLive(second)).toBe(true);
    expect(await db.select().from(passwordResetTokens)).toHaveLength(1);
  });

  it("rejects tokens that were never issued", async () => {
    await issueResetToken(ADA.id);
    expect(await resetTokenIsLive("")).toBe(false);
    expect(await resetTokenIsLive("not-a-real-token")).toBe(false);
    expect(await redeemResetToken("not-a-real-token", "whatever password")).toBeNull();
    expect(await verifyPassword(OLD_PASSWORD, await storedHash())).toBe(true);
  });
});

describe("sending the reset email", () => {
  const stubResend = () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: "email-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("APP_URL", "https://lyceum.example/");
    return fetchMock;
  };

  it("emails a working link to a registered address", async () => {
    const fetchMock = stubResend();
    await sendPasswordReset(ADA.email);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init!.headers).get("authorization")).toBe("Bearer re_test_key");
    const body = JSON.parse(String(init!.body)) as { to: string[]; text: string; html: string };
    expect(body.to).toEqual([ADA.email]);

    const link = body.text.match(/https:\/\/lyceum\.example\/reset-password\?token=([\w-]+)/);
    expect(link).not.toBeNull();
    expect(body.html).toContain(link![0]);
    expect(await redeemResetToken(link![1]!, "emailed new password")).toEqual({ email: ADA.email });
  });

  it("does nothing, silently, for an address without an account", async () => {
    const fetchMock = stubResend();
    await expect(sendPasswordReset("nobody@example.com")).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.select().from(passwordResetTokens)).toHaveLength(0);
  });

  it("prints the email instead of sending it when no key is set", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("RESEND_API_KEY", "");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    await sendPasswordReset(ADA.email);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(log.mock.calls.flat().join("\n")).toContain("/reset-password?token=");
  });

  it("surfaces a rejection from the provider", async () => {
    stubResend().mockResolvedValueOnce(new Response("invalid from address", { status: 422 }));
    await expect(sendPasswordReset(ADA.email)).rejects.toThrow(/422/);
  });

  it("escapes the link and greets by first name", () => {
    const email = resetEmail(ADA.email, "<b>Ada</b> Lovelace", "https://lyceum.example/reset-password?token=a&b=c");
    expect(email.text).toContain("Hi <b>Ada</b>,");
    expect(email.html).toContain("Hi &lt;b&gt;Ada&lt;/b&gt;,");
    expect(email.html).toContain('href="https://lyceum.example/reset-password?token=a&amp;b=c"');
  });
});

describe("throttling", () => {
  const now = new Date("2026-03-01T12:00:00Z");

  it("allows a few requests per address, then refuses, whether or not the address has an account", async () => {
    for (const email of [ADA.email, "nobody@example.com"]) {
      const answers: boolean[] = [];
      for (let i = 0; i < MAX_RESETS_PER_EMAIL + 1; i += 1) answers.push(await resetThrottled(email, null, now));
      expect(answers).toEqual([...Array<boolean>(MAX_RESETS_PER_EMAIL).fill(false), true]);
    }
  });

  it("refuses a caller who cycles through many addresses", async () => {
    const answers: boolean[] = [];
    for (let i = 0; i < MAX_RESETS_PER_IP + 1; i += 1) answers.push(await resetThrottled(`person${i}@example.com`, "203.0.113.7", now));
    expect(answers.slice(0, MAX_RESETS_PER_IP).every((refused) => !refused)).toBe(true);
    expect(answers.at(-1)).toBe(true);
    expect(await resetThrottled("someone@example.com", "203.0.113.8", now)).toBe(false);
  });

  it("starts fresh in the next window", async () => {
    for (let i = 0; i < MAX_RESETS_PER_EMAIL + 1; i += 1) await resetThrottled(ADA.email, null, now);
    expect(await resetThrottled(ADA.email, null, new Date(now.getTime() + 15 * 60 * 1000))).toBe(false);
  });
});
