import { rmSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { asc, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The turn loop, end to end: the real engine, the real Claude adapter and a
 * real SQLite file. Only the Anthropic client is replaced, by a script of
 * canned responses, so nothing here needs a key or the network.
 */

const claude = vi.hoisted(() => {
  type Step = { deltas?: string[]; message?: { content: object[]; stop_reason: string }; error?: unknown };
  // Read when `@/db` and the model are first imported, which is after this runs.
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR || "/tmp"}/lyceum-engine-test-${process.pid}-${Date.now()}.db`;
  delete process.env.TURSO_AUTH_TOKEN;
  process.env.ANTHROPIC_API_KEY = "test-key";
  return { script: [] as Step[], requests: [] as Record<string, unknown>[] };
});

vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  /** The real class, error types and all, with the one network call swapped for the script. */
  class ScriptedAnthropic extends actual.default {
    constructor() {
      super({ apiKey: "test-key" });
      const stream = (params: Record<string, unknown>) => {
        // A snapshot: the engine keeps appending to the conversation it sent.
        claude.requests.push(structuredClone(params));
        const step = claude.script.shift();
        const listeners: ((text: string) => void)[] = [];
        return {
          on(event: string, listener: (text: string) => void) {
            if (event === "text") listeners.push(listener);
          },
          async finalMessage() {
            if (!step) throw new Error("The test's script ran out of Claude responses.");
            for (const delta of step.deltas ?? []) listeners.forEach((listener) => listener(delta));
            if (step.error) throw step.error;
            return step.message;
          },
        };
      };
      Object.defineProperty(this, "beta", { value: { messages: { stream } } });
    }
  }
  return { ...actual, default: ScriptedAnthropic };
});

import { db } from "@/db";
import { messages, studySessions, tutors, users } from "@/db/schema";
import { EMPTY_PROFILE, initialProgress, type LearnerProfile, type SessionMode } from "@/lib/catalog";
import { newId } from "@/lib/ids";
import { loadTranscript, prepareTurn, runTurn, TurnRefused, type TurnEvent } from "./engine";
import { EMPTY_REPLY_NOTE } from "./prompt";
import { toolsFor } from "./tools";

// ── Scripted Claude responses ───────────────────────────────────────────────

const text = (value: string) => ({ type: "text", text: value });
const thinking = (signature: string) => ({ type: "thinking", thinking: "", signature });
const call = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input });

/** Claude finishes speaking. Its text is streamed word by word first. */
const says = (value: string, ...before: object[]) => ({
  deltas: value.match(/\S+\s*/g) ?? [],
  message: { content: [...before, text(value)], stop_reason: "end_turn" },
});
/** Claude calls tools and waits for their results. */
const calls = (...content: object[]) => ({ message: { content, stop_reason: "tool_use" } });
const stops = (stop_reason: string, ...content: object[]) => ({ message: { content, stop_reason } });
const fails = (error: unknown, deltas: string[] = []) => ({ deltas, error });

const answer = (id: string, correct: boolean, concept = "limits") => call(id, "record_answer", { correct, concept });

// ── A session to run turns against ──────────────────────────────────────────

const USER = `user_${newId(8)}`;
const SYSTEM = "You are a calculus tutor.";
const dbFile = process.env.TURSO_DATABASE_URL!.slice("file:".length);
/** When the tutor and session rows were last touched, well before any test runs. */
const SEEDED = 1_700_000_000_000;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.insert(users).values({ id: USER, email: `${USER}@example.test`, name: "Student", passwordHash: "x" });
});

afterAll(() => {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) rmSync(dbFile + suffix, { force: true });
});

beforeEach(() => {
  claude.script.length = 0;
  claude.requests.length = 0;
});

afterEach(() => {
  // Every scripted response should have been asked for.
  expect(claude.script).toHaveLength(0);
  vi.restoreAllMocks();
});

async function startSession(mode: SessionMode = "drill", profile: LearnerProfile = EMPTY_PROFILE) {
  const tutorId = `tutor_${newId(8)}`;
  const sessionId = `session_${newId(8)}`;
  const then = new Date(SEEDED);
  await db.insert(tutors).values({
    id: tutorId,
    userId: USER,
    name: "Ada",
    subject: "Calculus",
    icon: "book",
    color: "teal",
    style: "socratic",
    strictness: "standard",
    profile,
    updatedAt: then,
  });
  await db.insert(studySessions).values({
    id: sessionId,
    tutorId,
    userId: USER,
    mode,
    topic: "Limits",
    progress: initialProgress(mode),
    systemPrompt: SYSTEM,
    profileSyncedAt: then,
  });
  return { sessionId, tutorId };
}

/** One request to the messages route: store the student's text (if any) and generate the reply. */
async function turn(sessionId: string, said: string | undefined, ...script: (typeof claude.script)[number][]) {
  claude.script.push(...script);
  const prepared = await prepareTurn(USER, sessionId, said);
  const events: TurnEvent[] = [];
  await runTurn(prepared, (event) => events.push(event));
  const last = events.at(-1)!;
  /** The tutor's bubbles as the final event reported them. */
  const reply = "reply" in last ? last.reply : [];
  return { events, kinds: events.map((event) => event.t), last, reply };
}

const stored = async (sessionId: string) =>
  db.select().from(messages).where(eq(messages.sessionId, sessionId)).orderBy(asc(messages.id));
const shape = async (sessionId: string) => (await stored(sessionId)).map((row) => `${row.role}:${row.kind}`);
const sessionRow = async (sessionId: string) => (await db.select().from(studySessions).where(eq(studySessions.id, sessionId)))[0];
const tutorRow = async (tutorId: string) => (await db.select().from(tutors).where(eq(tutors.id, tutorId)))[0];
/** What Claude was sent on its nth call of the test. */
const request = (index: number) =>
  claude.requests[index] as { system: string; tools: { name: string }[]; messages: { role: string; content: { type: string; [key: string]: unknown }[] }[] };
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

// ── Tests ───────────────────────────────────────────────────────────────────

describe("a plain reply", () => {
  it("sends the stored conversation to Claude, streams the answer and stores it", async () => {
    const { sessionId } = await startSession("drill");
    const { events, last } = await turn(sessionId, "What is a limit?", says("A limit is where a function is heading.", thinking("sig1")));

    expect(claude.requests).toHaveLength(1);
    expect(request(0).system).toBe(SYSTEM);
    expect(request(0).tools.map((tool) => tool.name)).toEqual(toolsFor("drill").map((tool) => tool.name));
    expect(request(0).messages).toEqual([{ role: "user", content: [text("What is a limit?")] }]);

    const deltas = events.filter((event) => event.t === "delta").map((event) => event.text);
    expect(deltas.join("")).toBe("A limit is where a function is heading.");
    expect(deltas.length).toBeGreaterThan(1);

    const rows = await stored(sessionId);
    expect(rows.map((row) => `${row.role}:${row.kind}`)).toEqual(["user:text", "assistant:text"]);
    // Reasoning blocks are stored untouched so the turn can be replayed.
    expect(rows[1].content).toEqual([thinking("sig1"), text("A limit is where a function is heading.")]);
    expect(last).toEqual({
      t: "done",
      reply: [{ id: rows[1].id, role: "assistant", parts: [{ type: "text", text: "A limit is where a function is heading." }] }],
    });
  });

  it("replays earlier turns on the next one and frees the session in between", async () => {
    const { sessionId } = await startSession("open");
    await turn(sessionId, "First question", says("First answer."));
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();

    await turn(sessionId, "Second question", says("Second answer."));
    expect(request(1).messages.map((message) => [message.role, message.content[0].text])).toEqual([
      ["user", "First question"],
      ["assistant", "First answer."],
      ["user", "Second question"],
    ]);
  });

  it("drops a tool call that Claude made without waiting for its result", async () => {
    const { sessionId } = await startSession("drill");
    const { last } = await turn(sessionId, "x = 2", stops("end_turn", text("Correct ✅"), answer("toolu_stray", true)));

    expect(last.t).toBe("done");
    expect((await stored(sessionId))[1].content).toEqual([text("Correct ✅")]);
    expect((await sessionRow(sessionId)).progress.asked).toBe(0);
  });
});

describe("tool calls", () => {
  it("applies a tool, stores the round, and hands Claude the result", async () => {
    const { sessionId } = await startSession("drill");
    const { events, kinds, last } = await turn(sessionId, "x = 2", calls(thinking("sig1"), answer("toolu_1", true)), says("Correct ✅ Next question."));

    const rows = await stored(sessionId);
    expect(rows.map((row) => `${row.role}:${row.kind}`)).toEqual(["user:text", "assistant:text", "user:tool_results", "assistant:text"]);
    expect(rows[1].content).toEqual([thinking("sig1"), answer("toolu_1", true)]);
    expect(rows[2].content).toEqual([
      { type: "tool_result", tool_use_id: "toolu_1", content: "Recorded: correct. Score so far 1/1, current streak 1." },
    ]);

    // The second request carries the tool call and its result, exactly as stored.
    expect(request(1).messages.slice(1)).toEqual([
      { role: "assistant", content: rows[1].content },
      { role: "user", content: rows[2].content },
    ]);

    const session = await sessionRow(sessionId);
    expect(session.progress).toMatchObject({ asked: 1, correct: 1, streak: 1 });
    expect(session.status).toBe("active");
    expect(session.generatingAt).toBeNull();

    expect(kinds.slice(0, 2)).toEqual(["event", "state"]);
    expect(events[0]).toEqual({ t: "event", event: { kind: "answer", correct: true, concept: "limits" } });
    expect(events[1]).toEqual({ t: "state", state: { status: "active", progress: session.progress } });
    expect(last).toEqual({
      t: "done",
      reply: [
        {
          id: rows[1].id,
          role: "assistant",
          parts: [
            { type: "event", event: { kind: "answer", correct: true, concept: "limits" } },
            { type: "text", text: "Correct ✅ Next question." },
          ],
        },
      ],
    });
  });

  it("applies several calls from one response in order, each against the last one's state", async () => {
    const { sessionId } = await startSession("drill");
    const { kinds } = await turn(
      sessionId,
      "x = 2, then y = 3",
      calls(answer("toolu_a", true, "first"), answer("toolu_b", false, "second"), answer("toolu_c", true, "third")),
      says("Two of three."),
    );

    const results = (await stored(sessionId))[2].content as { tool_use_id: string; content: string }[];
    expect(results.map((result) => result.tool_use_id)).toEqual(["toolu_a", "toolu_b", "toolu_c"]);
    expect(results.map((result) => result.content.match(/Score so far (\d\/\d)/)?.[1])).toEqual(["1/1", "1/2", "2/3"]);
    expect((await sessionRow(sessionId)).progress).toMatchObject({ asked: 3, correct: 2, streak: 1, missed: ["second"] });
    expect(kinds.slice(0, 4)).toEqual(["event", "event", "event", "state"]);
  });

  it("returns a rejected call to Claude as an error, without a chip or a state change", async () => {
    const { sessionId } = await startSession("mastery");
    const { events, last } = await turn(
      sessionId,
      "I think it's 4",
      // Diagnostic answers aren't graded, and `correct` must be a boolean.
      calls(answer("toolu_1", true), call("toolu_2", "record_answer", { correct: "yes" }), call("toolu_3", "launch_rocket", {})),
      says("Diagnostic question 2 of 3."),
    );

    const results = (await stored(sessionId))[2].content as { tool_use_id: string; content: string; is_error?: boolean }[];
    expect(results.map((result) => result.is_error)).toEqual([true, true, true]);
    expect(results[0].content).toMatch(/Diagnostic answers aren't graded/);
    expect(results[1].content).toContain("INVALID_JSON");
    expect(results[2].content).toMatch(/Unknown tool/);

    expect(events.filter((event) => event.t === "event")).toEqual([]);
    expect((await sessionRow(sessionId)).progress).toEqual(initialProgress("mastery"));
    expect(last).toMatchObject({ t: "done", reply: [{ parts: [{ type: "text", text: "Diagnostic question 2 of 3." }] }] });
  });

  it("keeps going across several rounds until the tutor speaks", async () => {
    const { sessionId } = await startSession("drill");
    const { kinds, last } = await turn(
      sessionId,
      "x = 2",
      calls(answer("toolu_1", true)),
      calls(call("toolu_2", "update_learner_profile", { add_strengths: ["Quick with limits"] })),
      says("Correct ✅"),
    );

    expect(claude.requests).toHaveLength(3);
    expect(await shape(sessionId)).toEqual([
      "user:text",
      "assistant:text",
      "user:tool_results",
      "assistant:text",
      "user:tool_results",
      "assistant:text",
    ]);
    expect(kinds.filter((kind) => kind !== "delta")).toEqual(["event", "state", "event", "state", "done"]);
    // One bubble for the whole turn.
    expect(last).toMatchObject({ t: "done", reply: [{ parts: [{ type: "event" }, { type: "event" }, { type: "text" }] }] });
  });

  it("stops after eight rounds of tools with no words from the tutor", async () => {
    const { sessionId } = await startSession("drill");
    const rounds = Array.from({ length: 8 }, (_, index) => calls(answer(`toolu_${index}`, true)));
    const { last, reply } = await turn(sessionId, "x = 2", ...rounds);

    expect(claude.requests).toHaveLength(8);
    expect((await sessionRow(sessionId)).progress.asked).toBe(8);
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();
    // As the engine stands, this reports success with chips but no text.
    expect(last.t).toBe("done");
    expect(reply.flatMap((message) => message.parts).some((part) => part.type === "text")).toBe(false);
  });
});

describe("what a tool round writes", () => {
  it("saves a profile change on the tutor and marks the session as already told", async () => {
    const { sessionId, tutorId } = await startSession("open");
    await turn(
      sessionId,
      "I keep dropping minus signs",
      calls(call("toolu_1", "update_learner_profile", { add_struggles: ["Sign errors"], add_strengths: ["Factoring"] })),
      says("Noted. Let's practise."),
    );

    const tutor = await tutorRow(tutorId);
    const session = await sessionRow(sessionId);
    expect(tutor.profile.struggles).toMatchObject([{ text: "Sign errors", source: "tutor" }]);
    expect(tutor.profile.strengths).toMatchObject([{ text: "Factoring", source: "tutor" }]);
    expect(tutor.updatedAt.getTime()).toBeGreaterThan(SEEDED);
    expect(session.profileSyncedAt).toEqual(tutor.updatedAt);

    // So the next turn doesn't tell the tutor about its own change.
    await turn(sessionId, "Ready", says("Here we go."));
    expect(await shape(sessionId)).not.toContain("user:context");
  });

  it("leaves the tutor row alone when no call touched the profile", async () => {
    const { sessionId, tutorId } = await startSession("drill");
    await turn(sessionId, "x = 2", calls(answer("toolu_1", true)), says("Correct ✅"));
    expect((await tutorRow(tutorId)).updatedAt.getTime()).toBe(SEEDED);
    expect((await sessionRow(sessionId)).profileSyncedAt.getTime()).toBe(SEEDED);
  });

  it("completes the session, after which it takes no more turns", async () => {
    const { sessionId } = await startSession("drill");
    const { events } = await turn(
      sessionId,
      "done",
      calls(answer("toolu_1", true), call("toolu_2", "complete_session", { summary: "One for one." })),
      says("Nice work today."),
    );

    const session = await sessionRow(sessionId);
    expect(session.status).toBe("completed");
    expect(session.completedAt!.getTime()).toBeGreaterThan(SEEDED);
    expect(session.completedAt!.getTime()).toBeLessThanOrEqual(session.updatedAt.getTime());
    expect(session.progress).toMatchObject({ phase: "done", summary: "One for one.", asked: 1 });
    expect(events.find((event) => event.t === "state")).toMatchObject({ state: { status: "completed" } });

    await expect(prepareTurn(USER, sessionId, "one more?")).rejects.toMatchObject({ status: 409, code: "complete" });
  });

  it("writes the whole round or none of it", async () => {
    quiet();
    const { sessionId, tutorId } = await startSession("drill");
    // Make the third statement of the batch fail after the two inserts have run.
    await db.run(sql.raw(`CREATE TRIGGER fail_progress BEFORE UPDATE OF progress ON study_sessions BEGIN SELECT RAISE(ABORT, 'disk full'); END`));
    try {
      const { last, kinds } = await turn(
        sessionId,
        "x = 2",
        calls(answer("toolu_1", true), call("toolu_2", "update_learner_profile", { add_strengths: ["Limits"] })),
      );

      expect(last).toMatchObject({ t: "error", code: "failed", reply: [] });
      expect(kinds).toEqual(["error"]);
      expect(await shape(sessionId)).toEqual(["user:text"]);
      const session = await sessionRow(sessionId);
      expect(session.progress).toEqual(initialProgress("drill"));
      expect(session.generatingAt).toBeNull();
      expect((await tutorRow(tutorId)).profile).toEqual(EMPTY_PROFILE);
    } finally {
      await db.run(sql.raw("DROP TRIGGER fail_progress"));
    }

    // The student's message is still waiting, so a retry needs no new text.
    const retry = await turn(sessionId, undefined, calls(answer("toolu_3", true)), says("Correct ✅"));
    expect(retry.last.t).toBe("done");
    expect((await sessionRow(sessionId)).progress.asked).toBe(1);
  });
});

describe("a declined reply", () => {
  it("sets the student's message aside so it can't block the session", async () => {
    const { sessionId } = await startSession("open");
    await turn(sessionId, "Hello", says("Hi! What shall we look at?"));
    const { last, kinds } = await turn(sessionId, "Something the classifier dislikes", stops("refusal"));

    expect(kinds).toEqual(["error"]);
    expect(last).toMatchObject({ t: "error", code: "declined", reply: [] });
    const rows = await stored(sessionId);
    expect(rows.map((row) => row.excluded)).toEqual([false, false, true]);
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();

    // Nothing is waiting for a reply now, and the next request leaves the message out.
    await expect(prepareTurn(USER, sessionId, undefined)).rejects.toMatchObject({ status: 409, code: "idle" });
    await turn(sessionId, "A better question", says("Good question."));
    expect(request(2).messages.map((message) => message.content[0].text)).toEqual(["Hello", "Hi! What shall we look at?", "A better question"]);
    expect((await loadTranscript(sessionId)).filter((row) => row.excluded)).toHaveLength(1);
  });

  it("stores nothing from the declined response, even text it had started", async () => {
    const { sessionId } = await startSession("open");
    const { events, last } = await turn(sessionId, "Tell me about it", {
      deltas: ["Well, "],
      message: { content: [text("Well, ")], stop_reason: "refusal" },
    });

    expect(events[0]).toEqual({ t: "delta", text: "Well, " });
    expect(last).toMatchObject({ t: "error", code: "declined", reply: [] });
    expect(await shape(sessionId)).toEqual(["user:text"]);
  });

  it("keeps the student's message when the decline comes after a tool round", async () => {
    const { sessionId } = await startSession("drill");
    const { last } = await turn(sessionId, "x = 2", calls(answer("toolu_1", true)), stops("refusal"));

    expect(last).toMatchObject({ t: "error", code: "declined", reply: [{ parts: [{ type: "event" }] }] });
    const rows = await stored(sessionId);
    expect(rows.map((row) => `${row.role}:${row.kind}`)).toEqual(["user:text", "assistant:text", "user:tool_results"]);
    expect(rows.some((row) => row.excluded)).toBe(false);
    // The recorded answer stands, and the tool result is still owed a reply.
    expect((await sessionRow(sessionId)).progress.asked).toBe(1);
    const retry = await turn(sessionId, undefined, says("Correct ✅"));
    expect(retry.last.t).toBe("done");
  });

  it("stores a fallback model's answer without the declined model's reasoning", async () => {
    const { sessionId } = await startSession("drill");
    const fallback = { type: "fallback", from: "model-a", to: "model-b" };
    await turn(
      sessionId,
      "x = 2",
      calls(thinking("old"), answer("toolu_old", false), fallback, thinking("new"), answer("toolu_new", true)),
      says("Correct ✅"),
    );

    const rows = await stored(sessionId);
    expect(rows[1].content).toEqual([fallback, thinking("new"), answer("toolu_new", true)]);
    // Only the call that survived is run and answered.
    expect((rows[2].content as { tool_use_id: string }[]).map((result) => result.tool_use_id)).toEqual(["toolu_new"]);
    expect((await sessionRow(sessionId)).progress).toMatchObject({ asked: 1, correct: 1 });
  });
});

describe("a truncated reply", () => {
  it("never runs a tool call that was cut off", async () => {
    const { sessionId } = await startSession("drill");
    const { last, kinds } = await turn(sessionId, "x = 2", stops("max_tokens", text("Let me record that."), answer("toolu_1", true)));

    expect(kinds).toEqual(["error"]);
    expect(last).toEqual({ t: "error", code: "failed", message: "Your tutor's reply was cut off. Try again.", reply: [] });
    expect(await shape(sessionId)).toEqual(["user:text"]);
    const session = await sessionRow(sessionId);
    expect(session.progress.asked).toBe(0);
    expect(session.generatingAt).toBeNull();
  });

  it("keeps the rounds that finished before the cut", async () => {
    const { sessionId } = await startSession("drill");
    const { last } = await turn(sessionId, "x = 2", calls(answer("toolu_1", true)), stops("max_tokens", answer("toolu_2", true)));

    expect(last).toMatchObject({ t: "error", code: "failed", reply: [{ parts: [{ type: "event" }] }] });
    expect(await shape(sessionId)).toEqual(["user:text", "assistant:text", "user:tool_results"]);
    expect((await sessionRow(sessionId)).progress.asked).toBe(1);
  });

  it("treats text that hit the length limit, with no tool call, as a finished reply", async () => {
    const { sessionId } = await startSession("open");
    const { last } = await turn(sessionId, "Explain everything", stops("max_tokens", text("It all starts with")));
    expect(last).toMatchObject({ t: "done", reply: [{ parts: [{ type: "text", text: "It all starts with" }] }] });
  });
});

describe("an empty reply", () => {
  it("asks once more, with a note the student never sees", async () => {
    const { sessionId } = await startSession("open");
    const { last, reply } = await turn(sessionId, "Hello?", stops("end_turn", thinking("sig1")), says("Sorry, here I am."));

    const rows = await stored(sessionId);
    expect(rows.map((row) => `${row.role}:${row.kind}`)).toEqual(["user:text", "assistant:text", "user:context", "assistant:text"]);
    expect(rows[2].content).toEqual([text(EMPTY_REPLY_NOTE)]);
    expect(request(1).messages.at(-1)).toEqual({ role: "user", content: [text(EMPTY_REPLY_NOTE)] });
    expect(last).toMatchObject({ t: "done", reply: [{ parts: [{ type: "text", text: "Sorry, here I am." }] }] });
    expect(reply).toHaveLength(1);
  });

  it("stores no row for a response with nothing in it", async () => {
    const { sessionId } = await startSession("open");
    await turn(sessionId, "Hello?", stops("end_turn"), says("Here I am."));
    expect(await shape(sessionId)).toEqual(["user:text", "user:context", "assistant:text"]);
  });

  it("gives up after a second empty reply", async () => {
    const { sessionId } = await startSession("open");
    const { last } = await turn(sessionId, "Hello?", stops("end_turn", text("  \n")), stops("end_turn", text("")));

    expect(claude.requests).toHaveLength(2);
    expect(last).toEqual({ t: "error", code: "failed", message: "Your tutor didn't say anything. Try again.", reply: [] });
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();
  });
});

describe("when Claude can't be reached", () => {
  const headers = new Headers();
  const body = { type: "error", error: { type: "api_error", message: "nope" } };

  it.each([
    ["a rejected key", () => new Anthropic.AuthenticationError(401, body, "nope", headers), "config"],
    ["a missing model", () => new Anthropic.NotFoundError(404, body, "nope", headers), "config"],
    ["a rate limit", () => new Anthropic.RateLimitError(429, body, "nope", headers), "busy"],
    ["an overloaded API", () => new Anthropic.InternalServerError(529, body, "nope", headers), "busy"],
    ["a bad request", () => new Anthropic.BadRequestError(400, body, "nope", headers), "failed"],
  ] as const)("reports %s without retrying, and frees the session", async (_name, error, code) => {
    quiet();
    const { sessionId } = await startSession("open");
    const { last, kinds } = await turn(sessionId, "Hello", fails(error()));

    expect(claude.requests).toHaveLength(1);
    expect(kinds).toEqual(["error"]);
    expect(last).toMatchObject({ t: "error", code, reply: [] });
    expect((last as { message: string }).message).not.toContain("nope");
    expect(await shape(sessionId)).toEqual(["user:text"]);
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();
  });

  it("retries a dropped stream and tells the page to discard the partial text", async () => {
    const { sessionId } = await startSession("open");
    const { kinds, last } = await turn(sessionId, "Hello", fails(new Error("socket hang up"), ["Hi "]), says("Hi there."));

    expect(claude.requests).toHaveLength(2);
    expect(claude.requests[1]).toEqual(claude.requests[0]);
    expect(kinds).toEqual(["delta", "reset", "delta", "delta", "done"]);
    expect(last).toMatchObject({ t: "done", reply: [{ parts: [{ type: "text", text: "Hi there." }] }] });
  });

  it("gives up on a stream that keeps dropping", async () => {
    quiet();
    const { sessionId } = await startSession("open");
    const drop = () => fails(new Error("socket hang up"));
    const { kinds, last } = await turn(sessionId, "Hello", drop(), drop(), drop());

    expect(claude.requests).toHaveLength(3);
    expect(kinds).toEqual(["reset", "reset", "error"]);
    expect(last).toMatchObject({ t: "error", code: "failed", reply: [] });
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();
  });
});

describe("prepareTurn", () => {
  it("refuses a session that isn't the caller's", async () => {
    const { sessionId } = await startSession("open");
    await expect(prepareTurn("someone_else", sessionId, "Hi")).rejects.toBeInstanceOf(TurnRefused);
    await expect(prepareTurn("someone_else", sessionId, "Hi")).rejects.toMatchObject({ status: 404, code: "missing" });
    expect(await shape(sessionId)).toEqual([]);
  });

  it("allows one reply at a time, and takes over a lock that has gone stale", async () => {
    const { sessionId } = await startSession("open");
    const first = await prepareTurn(USER, sessionId, "Hi");
    await expect(prepareTurn(USER, sessionId, "Hi again")).rejects.toMatchObject({ status: 409, code: "busy" });
    expect(await shape(sessionId)).toEqual(["user:text"]);

    await db
      .update(studySessions)
      .set({ generatingAt: new Date(Date.now() - 151_000) })
      .where(eq(studySessions.id, sessionId));
    const second = await prepareTurn(USER, sessionId, "Hi again");
    expect(second.rows).toHaveLength(first.rows.length + 1);
    expect(second.sent).toMatchObject({ role: "user", parts: [{ type: "text", text: "Hi again" }] });
  });

  it("has nothing to do without a message unless a reply is owed, and lets go of the session", async () => {
    const { sessionId } = await startSession("open");
    await expect(prepareTurn(USER, sessionId, undefined)).rejects.toMatchObject({ status: 409, code: "idle" });
    expect((await sessionRow(sessionId)).generatingAt).toBeNull();
  });

  it("tells the tutor once when the student has edited their profile", async () => {
    const { sessionId, tutorId } = await startSession("open");
    const edited = new Date(SEEDED + 500_000);
    await db
      .update(tutors)
      .set({ profile: { ...EMPTY_PROFILE, goal: "Pass the AP exam" }, updatedAt: edited })
      .where(eq(tutors.id, tutorId));

    await turn(sessionId, "Hi", says("Hello."));
    const rows = await stored(sessionId);
    expect(rows.map((row) => `${row.role}:${row.kind}`)).toEqual(["user:context", "user:text", "assistant:text"]);
    expect(JSON.stringify(rows[0].content)).toContain("Pass the AP exam");
    expect(request(0).messages.map((message) => message.role)).toEqual(["user", "user"]);
    expect((await sessionRow(sessionId)).profileSyncedAt).toEqual(edited);

    await turn(sessionId, "Next", says("Onward."));
    expect((await shape(sessionId)).filter((kind) => kind === "user:context")).toHaveLength(1);
  });

  it("still treats a declined message as owed a reply when a profile note came with it", async () => {
    const { sessionId, tutorId } = await startSession("open");
    await db
      .update(tutors)
      .set({ updatedAt: new Date(SEEDED + 500_000) })
      .where(eq(tutors.id, tutorId));
    const { last } = await turn(sessionId, "Something the classifier dislikes", stops("refusal"));
    expect(last).toMatchObject({ t: "error", code: "declined" });
    expect((await stored(sessionId)).map((row) => [row.kind, row.excluded])).toEqual([
      ["context", false],
      ["text", true],
    ]);

    // As the engine stands: the leftover note counts as the student speaking
    // last, so an empty retry is accepted and Claude is sent the note alone.
    const retry = await turn(sessionId, undefined, says("Hello again."));
    expect(retry.last.t).toBe("done");
    expect(request(1).messages).toHaveLength(1);
    expect(request(1).messages[0].content[0].text).toContain("app_note");
  });
});
