"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { messages, studySessions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { initialProgress } from "@/lib/catalog";
import { findSession, findTutor } from "@/lib/data";
import { newId } from "@/lib/ids";
import { buildSystemPrompt, openingMessage } from "@/lib/tutor/prompt";
import { firstName } from "@/lib/auth";
import { fieldErrors, newSessionSchema } from "@/lib/validation";
import type { ActionResult } from "./tutors";

export async function startStudySession(tutorId: string, input: { mode: string; topic: string }): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = newSessionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const tutor = await findTutor(user.id, tutorId);
  if (!tutor) return { ok: false, errors: { form: "Tutor not found." } };
  const { mode, topic } = parsed.data;

  // The tutor opens every session knowing how the last few went.
  const past = await db
    .select({
      topic: studySessions.topic,
      mode: studySessions.mode,
      completedAt: studySessions.completedAt,
      progress: studySessions.progress,
    })
    .from(studySessions)
    .where(and(eq(studySessions.tutorId, tutorId), eq(studySessions.status, "completed")))
    .orderBy(desc(studySessions.completedAt))
    .limit(4);

  const now = new Date();
  const id = newId();
  await db.batch([
    db.insert(studySessions).values({
      id,
      tutorId,
      userId: user.id,
      mode,
      topic,
      progress: initialProgress(mode),
      systemPrompt: buildSystemPrompt({ studentName: firstName(user.name), tutor, mode, topic, past, now }),
      profileSyncedAt: tutor.updatedAt,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(messages).values({
      sessionId: id,
      role: "user",
      kind: "text",
      content: [{ type: "text", text: openingMessage(mode, topic) }],
    }),
  ]);
  redirect(`/app/tutors/${tutorId}/sessions/${id}`);
}

/** Closes a session early. Whatever progress was made is kept. */
export async function endStudySession(sessionId: string): Promise<void> {
  const user = await requireUser();
  const found = await findSession(user.id, sessionId);
  if (!found || found.session.status === "completed") return;
  const now = new Date();
  await db
    .update(studySessions)
    .set({ status: "completed", completedAt: now, updatedAt: now, progress: { ...found.session.progress, phase: "done" } })
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, user.id)));
  refresh();
}

export async function deleteStudySession(sessionId: string): Promise<void> {
  const user = await requireUser();
  const found = await findSession(user.id, sessionId);
  if (!found) return;
  await db.batch([
    db.delete(messages).where(eq(messages.sessionId, sessionId)),
    db.delete(studySessions).where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, user.id))),
  ]);
  refresh();
}
