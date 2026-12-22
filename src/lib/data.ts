import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { studySessions, tutors, type StudySession, type Tutor } from "@/db/schema";
import type { SessionMode, SessionProgress } from "@/lib/catalog";
import { daysUntil, percent } from "@/lib/utils";

/**
 * Read side of the data layer. Every function takes the signed-in user's id
 * and filters by it, so a guessed id can never reach someone else's data.
 */

export type SessionSummary = {
  id: string;
  tutorId: string;
  mode: SessionMode;
  topic: string;
  status: "active" | "completed";
  progress: SessionProgress;
  updatedAt: Date;
  completedAt: Date | null;
};

export type TutorStats = {
  sessions: number;
  completed: number;
  asked: number;
  correct: number;
  accuracy: number | null;
  /** Most recently touched unfinished session. */
  active: SessionSummary | null;
  lastStudied: Date | null;
};

const summaryColumns = {
  id: studySessions.id,
  tutorId: studySessions.tutorId,
  mode: studySessions.mode,
  topic: studySessions.topic,
  status: studySessions.status,
  progress: studySessions.progress,
  updatedAt: studySessions.updatedAt,
  completedAt: studySessions.completedAt,
};

export async function listTutors(userId: string): Promise<Tutor[]> {
  return db.select().from(tutors).where(eq(tutors.userId, userId)).orderBy(desc(tutors.updatedAt));
}

export async function findTutor(userId: string, tutorId: string): Promise<Tutor | null> {
  const [tutor] = await db.select().from(tutors).where(and(eq(tutors.id, tutorId), eq(tutors.userId, userId)));
  return tutor ?? null;
}

export async function listSessions(userId: string, tutorId?: string): Promise<SessionSummary[]> {
  return db
    .select(summaryColumns)
    .from(studySessions)
    .where(tutorId ? and(eq(studySessions.userId, userId), eq(studySessions.tutorId, tutorId)) : eq(studySessions.userId, userId))
    .orderBy(desc(studySessions.updatedAt))
    .limit(300);
}

export async function findSession(
  userId: string,
  sessionId: string,
): Promise<{ session: StudySession; tutor: Tutor } | null> {
  const [found] = await db
    .select({ session: studySessions, tutor: tutors })
    .from(studySessions)
    .innerJoin(tutors, eq(tutors.id, studySessions.tutorId))
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)));
  return found ?? null;
}

export function statsFor(sessions: SessionSummary[]): TutorStats {
  const asked = sessions.reduce((sum, session) => sum + session.progress.asked, 0);
  const correct = sessions.reduce((sum, session) => sum + session.progress.correct, 0);
  return {
    sessions: sessions.length,
    completed: sessions.filter((session) => session.status === "completed").length,
    asked,
    correct,
    accuracy: percent(correct, asked),
    active: sessions.find((session) => session.status === "active") ?? null,
    lastStudied: sessions[0]?.updatedAt ?? null,
  };
}

export function groupByTutor(sessions: SessionSummary[]): Map<string, SessionSummary[]> {
  const groups = new Map<string, SessionSummary[]>();
  for (const session of sessions) {
    const list = groups.get(session.tutorId);
    if (list) list.push(session);
    else groups.set(session.tutorId, [session]);
  }
  return groups;
}

export type UpcomingExam = { tutor: Tutor; name: string; date: string; days: number };

/** Exams across all tutors that haven't happened yet, soonest first. */
export function upcomingExams(list: Tutor[], now = new Date()): UpcomingExam[] {
  return list
    .flatMap((tutor) =>
      tutor.profile.exams.map((exam) => ({ tutor, name: exam.name, date: exam.date, days: daysUntil(exam.date, now) })),
    )
    .filter((exam): exam is UpcomingExam => exam.days !== null && exam.days >= 0)
    .sort((a, b) => a.days - b.days);
}

/** One-line description of where a session stands, for lists and cards. */
export function progressLabel(session: Pick<SessionSummary, "mode" | "status" | "progress">): string {
  const { progress } = session;
  if (session.mode === "mastery") {
    if (session.status === "completed" && progress.final.length) {
      return `Final test ${progress.final.filter((item) => item.correct).length}/${progress.final.length}`;
    }
    if (progress.phase === "diagnostic") return "Diagnostic";
    if (progress.phase === "final") return `Final test · question ${Math.min(progress.final.length + 1, 5)} of 5`;
    const done = progress.plan.filter((step) => step.status === "done").length;
    return `Step ${Math.min(done + 1, progress.plan.length)} of ${progress.plan.length}`;
  }
  if (progress.asked) return `${progress.correct}/${progress.asked} correct`;
  return session.status === "completed" ? "Ended" : "Just started";
}
