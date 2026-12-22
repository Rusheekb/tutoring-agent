import "server-only";
import { and, asc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { messages, studySessions, tutors, type StudySession, type Tutor } from "@/db/schema";
import type { SessionProgress } from "@/lib/catalog";
import { newId } from "@/lib/ids";
import { explainFailure, tutorModel } from "./model";
import { EMPTY_REPLY_NOTE, profileUpdateNote } from "./prompt";
import { applyTool, eventFor, toolsFor, type ToolState, type TutorEvent } from "./tools";
import {
  awaitingReply,
  forStorage,
  hasVisibleText,
  toApiMessages,
  toChat,
  toolCalls,
  type ChatMessage,
  type TranscriptRow,
} from "./transcript";

/** What the session page needs to redraw itself. */
export type SessionView = { status: "active" | "completed"; progress: SessionProgress };

/** Newline-delimited JSON events streamed to the browser during a turn. */
export type TurnEvent =
  | { t: "delta"; text: string }
  | { t: "reset" }
  | { t: "event"; event: TutorEvent }
  | { t: "state"; state: SessionView }
  | { t: "done"; reply: ChatMessage[] }
  | { t: "error"; code: "declined" | "busy" | "config" | "failed"; message: string; reply: ChatMessage[] };

/** A reply still being generated holds the session for at most this long. */
const LOCK_MS = 150_000;
const MAX_ROUNDS = 8;

export class TurnRefused extends Error {
  constructor(
    readonly status: 404 | 409,
    /** `busy`: a reply is being generated. `idle`: nothing is waiting for one. */
    readonly code: "missing" | "complete" | "busy" | "idle",
    message: string,
  ) {
    super(message);
  }
}

export async function loadTranscript(sessionId: string): Promise<TranscriptRow[]> {
  return db
    .select({
      id: messages.id,
      role: messages.role,
      kind: messages.kind,
      content: messages.content,
      excluded: messages.excluded,
    })
    .from(messages)
    .where(eq(messages.sessionId, sessionId))
    .orderBy(asc(messages.id));
}

async function append(sessionId: string, row: Omit<TranscriptRow, "id" | "excluded">): Promise<TranscriptRow> {
  const [inserted] = await db
    .insert(messages)
    .values({ sessionId, role: row.role, kind: row.kind, content: row.content })
    .returning({ id: messages.id });
  return { ...row, id: inserted.id, excluded: false };
}

export type PreparedTurn = {
  session: StudySession;
  tutor: Tutor;
  rows: TranscriptRow[];
  /** The student's message stored for this turn, if they sent one. */
  sent: ChatMessage | null;
};

/**
 * Everything that can fail before streaming starts: ownership, session state,
 * the one-reply-at-a-time lock, and storing the student's message.
 */
export async function prepareTurn(userId: string, sessionId: string, text: string | undefined): Promise<PreparedTurn> {
  const [found] = await db
    .select({ session: studySessions, tutor: tutors })
    .from(studySessions)
    .innerJoin(tutors, eq(tutors.id, studySessions.tutorId))
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)));
  if (!found) throw new TurnRefused(404, "missing", "Session not found.");
  const { session, tutor } = found;
  if (session.status === "completed") throw new TurnRefused(409, "complete", "This session is complete.");

  const now = new Date();
  const [locked] = await db
    .update(studySessions)
    .set({ generatingAt: now })
    .where(
      and(
        eq(studySessions.id, sessionId),
        or(isNull(studySessions.generatingAt), lt(studySessions.generatingAt, new Date(now.getTime() - LOCK_MS))),
      ),
    )
    .returning({ id: studySessions.id });
  if (!locked) throw new TurnRefused(409, "busy", "Your tutor is still replying.");

  try {
    const rows = await loadTranscript(sessionId);
    let sent: ChatMessage | null = null;

    if (text) {
      if (tutor.updatedAt > session.profileSyncedAt) {
        rows.push(
          await append(sessionId, {
            role: "user",
            kind: "context",
            content: [{ type: "text", text: profileUpdateNote(tutor.profile, now) }],
          }),
        );
        await db.update(studySessions).set({ profileSyncedAt: tutor.updatedAt }).where(eq(studySessions.id, sessionId));
        session.profileSyncedAt = tutor.updatedAt;
      }
      const row = await append(sessionId, { role: "user", kind: "text", content: [{ type: "text", text }] });
      rows.push(row);
      sent = { id: row.id, role: "user", parts: [{ type: "text", text }] };
    } else if (!awaitingReply(rows)) {
      throw new TurnRefused(409, "idle", "There is nothing to reply to.");
    }
    return { session, tutor, rows, sent };
  } catch (error) {
    await release(sessionId);
    throw error;
  }
}

async function release(sessionId: string) {
  await db.update(studySessions).set({ generatingAt: null }).where(eq(studySessions.id, sessionId));
}

const lastText = (rows: TranscriptRow[]) => {
  const row = rows.findLast((item) => item.role === "user" && item.kind === "text" && !item.excluded);
  const block = (row?.content as { type: string; text?: string }[] | undefined)?.find((item) => item.type === "text");
  return { row, text: block?.text ?? "" };
};

/**
 * Generates the tutor's reply: calls the model, runs its tool calls against
 * the session, stores every step, and repeats until the tutor has spoken.
 * Each round is written in one batch, so the stored conversation is always
 * replayable even if the request dies half-way.
 */
export async function runTurn(prepared: PreparedTurn, emit: (event: TurnEvent) => void): Promise<void> {
  const { session, tutor, rows } = prepared;
  const model = tutorModel();
  const tools = toolsFor(session.mode);
  const firstNewRow = rows.length;
  let state: ToolState = { mode: session.mode, status: session.status, progress: session.progress, profile: tutor.profile };
  let nudged = false;
  let toolResults: { content: string; isError: boolean }[] | null = null;

  const reply = () => toChat(rows.slice(firstNewRow)).filter((message) => message.role === "assistant");

  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const student = lastText(rows);
      const response = await model.reply({
        system: session.systemPrompt,
        messages: toApiMessages(rows),
        tools,
        onText: (text) => emit({ t: "delta", text }),
        onReset: () => emit({ t: "reset" }),
        demo: {
          topic: session.topic,
          state,
          studentTurns: rows.filter((row) => row.role === "user" && row.kind === "text" && !row.excluded).length,
          lastStudentText: student.text,
          toolResults,
        },
      });

      if (response.stop === "declined") {
        // Keep the declined message out of future requests so it can't jam the session.
        if (round === 0 && student.row && rows.at(-1)?.id === student.row.id) {
          await db.update(messages).set({ excluded: true }).where(eq(messages.id, student.row.id));
          student.row.excluded = true;
        }
        emit({
          t: "error",
          code: "declined",
          message: "Your tutor couldn't respond to that message. Try putting it another way.",
          reply: reply(),
        });
        return;
      }
      if (response.stop === "truncated") {
        emit({ t: "error", code: "failed", message: "Your tutor's reply was cut off. Try again.", reply: reply() });
        return;
      }

      let content = forStorage(response.content);

      if (response.stop === "end") {
        // A tool call that isn't going to be answered must not be stored.
        content = content.filter((block) => (block as { type: string }).type !== "tool_use");
        if (content.length) rows.push(await append(session.id, { role: "assistant", kind: "text", content }));
        if (hasVisibleText(content)) break;
        if (nudged) {
          emit({ t: "error", code: "failed", message: "Your tutor didn't say anything. Try again.", reply: reply() });
          return;
        }
        nudged = true;
        rows.push(await append(session.id, { role: "user", kind: "context", content: [{ type: "text", text: EMPTY_REPLY_NOTE }] }));
        continue;
      }

      // Tools: apply each call to the session, then store the whole round at once.
      const now = Date.now();
      const before = state;
      const results: { type: "tool_result"; tool_use_id: string; content: string; is_error?: true }[] = [];
      const events: TutorEvent[] = [];
      toolResults = [];
      for (const callBlock of toolCalls(content)) {
        const outcome = applyTool(state, callBlock.name, callBlock.input, now, () => newId(10));
        state = outcome.state;
        results.push({
          type: "tool_result",
          tool_use_id: callBlock.id,
          content: outcome.result,
          ...(outcome.isError ? { is_error: true as const } : {}),
        });
        toolResults.push({ content: outcome.result, isError: outcome.isError });
        const event = outcome.isError ? null : eventFor(callBlock.name, callBlock.input);
        if (event) events.push(event);
      }

      const stamp = new Date(now);
      const profileChanged = state.profile !== before.profile;
      const insertAssistant = db
        .insert(messages)
        .values({ sessionId: session.id, role: "assistant", kind: "text", content })
        .returning({ id: messages.id });
      const insertResults = db
        .insert(messages)
        .values({ sessionId: session.id, role: "user", kind: "tool_results", content: results })
        .returning({ id: messages.id });
      const saveSession = db
        .update(studySessions)
        .set({
          progress: state.progress,
          status: state.status,
          updatedAt: stamp,
          ...(state.status === "completed" && before.status !== "completed" ? { completedAt: stamp } : {}),
          // The tutor made this profile change itself, so it needs no note about it.
          ...(profileChanged ? { profileSyncedAt: stamp } : {}),
        })
        .where(eq(studySessions.id, session.id));
      const [assistantRow, resultRow] = profileChanged
        ? await db.batch([
            insertAssistant,
            insertResults,
            saveSession,
            db.update(tutors).set({ profile: state.profile, updatedAt: stamp }).where(eq(tutors.id, tutor.id)),
          ])
        : await db.batch([insertAssistant, insertResults, saveSession]);
      rows.push({ id: assistantRow[0].id, role: "assistant", kind: "text", content, excluded: false });
      rows.push({ id: resultRow[0].id, role: "user", kind: "tool_results", content: results, excluded: false });

      for (const event of events) emit({ t: "event", event });
      emit({ t: "state", state: { status: state.status, progress: state.progress } });
    }

    await db.update(studySessions).set({ updatedAt: new Date() }).where(eq(studySessions.id, session.id));
    emit({ t: "done", reply: reply() });
  } catch (error) {
    console.error(`[tutor] turn failed for session ${session.id}`, error);
    emit({ t: "error", ...explainFailure(error), reply: reply() });
  } finally {
    await release(session.id);
  }
}
