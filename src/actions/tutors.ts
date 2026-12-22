"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { messages, studySessions, tutors } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { EMPTY_PROFILE, type LearnerProfile } from "@/lib/catalog";
import { findTutor } from "@/lib/data";
import { newId } from "@/lib/ids";
import { dedupeItems, fieldErrors, profileSchema, tutorSchema, type TutorInput } from "@/lib/validation";

export type ActionResult = { ok: true } | { ok: false; errors: Record<string, string> };

const MAX_TUTORS = 24;

function tidy(profile: LearnerProfile): LearnerProfile {
  return { ...profile, struggles: dedupeItems(profile.struggles), strengths: dedupeItems(profile.strengths) };
}

export async function createTutor(input: { tutor: TutorInput; profile: LearnerProfile }): Promise<ActionResult> {
  const user = await requireUser();
  const tutor = tutorSchema.safeParse(input.tutor);
  if (!tutor.success) return { ok: false, errors: fieldErrors(tutor.error) };
  const profile = profileSchema.safeParse({ ...EMPTY_PROFILE, ...input.profile });
  if (!profile.success) return { ok: false, errors: { form: "Some of the details about you couldn't be saved. Check them and try again." } };

  const owned = await db.select({ id: tutors.id }).from(tutors).where(eq(tutors.userId, user.id));
  if (owned.length >= MAX_TUTORS) {
    return { ok: false, errors: { form: `You can have up to ${MAX_TUTORS} tutors. Delete one to make room.` } };
  }

  const id = newId();
  await db.insert(tutors).values({ id, userId: user.id, ...tutor.data, profile: tidy(profile.data) });
  redirect(`/app/tutors/${id}`);
}

export async function updateTutor(tutorId: string, input: TutorInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = tutorSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const existing = await findTutor(user.id, tutorId);
  if (!existing) return { ok: false, errors: { form: "Tutor not found." } };

  // Look and personality don't touch `updatedAt`: that timestamp tells running
  // sessions the *learner profile* changed.
  await db.update(tutors).set(parsed.data).where(and(eq(tutors.id, tutorId), eq(tutors.userId, user.id)));
  refresh();
  return { ok: true };
}

export async function saveProfile(tutorId: string, input: LearnerProfile): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const existing = await findTutor(user.id, tutorId);
  if (!existing) return { ok: false, errors: { form: "Tutor not found." } };

  await db
    .update(tutors)
    .set({ profile: tidy(parsed.data), updatedAt: new Date() })
    .where(and(eq(tutors.id, tutorId), eq(tutors.userId, user.id)));
  refresh();
  return { ok: true };
}

export async function deleteTutor(tutorId: string): Promise<void> {
  const user = await requireUser();
  const existing = await findTutor(user.id, tutorId);
  if (existing) {
    const sessionIds = db.select({ id: studySessions.id }).from(studySessions).where(eq(studySessions.tutorId, tutorId));
    await db.batch([
      db.delete(messages).where(inArray(messages.sessionId, sessionIds)),
      db.delete(studySessions).where(eq(studySessions.tutorId, tutorId)),
      db.delete(tutors).where(and(eq(tutors.id, tutorId), eq(tutors.userId, user.id))),
    ]);
  }
  redirect("/app");
}
