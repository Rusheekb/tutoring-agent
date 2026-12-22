import { ArrowRight, CalendarDays, NotebookPen } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SessionRow } from "@/components/session-row";
import { SessionStarter } from "@/components/session-starter";
import { tint } from "@/components/tutor-mark";
import { Badge, Card, Skeleton } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { SESSION_MODES, SESSION_MODE_KEYS, type SessionMode } from "@/lib/catalog";
import { findTutor, listSessions, progressLabel, statsFor } from "@/lib/data";
import { countdownLabel, daysUntil, relativeTime, shortDate, truncate } from "@/lib/utils";

type Props = { params: Promise<{ tutorId: string }>; searchParams: Promise<{ mode?: string; topic?: string }> };

export default function TutorStudyPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      }
    >
      <Study {...props} />
    </Suspense>
  );
}

async function Study({ params, searchParams }: Props) {
  const [{ tutorId }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const tutor = await findTutor(user.id, tutorId);
  if (!tutor) notFound();
  const sessions = await listSessions(user.id, tutorId);
  const stats = statsFor(sessions);
  const { profile } = tutor;

  const exams = profile.exams
    .map((exam) => ({ ...exam, days: daysUntil(exam.date) }))
    .filter((exam): exam is typeof exam & { days: number } => exam.days !== null && exam.days >= 0)
    .sort((a, b) => a.days - b.days);

  // Offer the freshest weak spots first, then whatever is due soonest.
  const suggestions = [
    ...[...profile.struggles]
      .sort((a, b) => b.addedAt - a.addedAt)
      .slice(0, 3)
      .map((item) => ({ label: truncate(item.text, 36), topic: item.text, mode: "mastery" as SessionMode })),
    ...exams.slice(0, 1).map((exam) => ({ label: `Drill for ${truncate(exam.name, 24)}`, topic: `Review for ${exam.name}`, mode: "drill" as SessionMode })),
  ];

  const initialMode = SESSION_MODE_KEYS.find((key) => key === query.mode);
  const active = sessions.filter((session) => session.status === "active");
  const finished = sessions.filter((session) => session.status === "completed");
  const hasProfile = Boolean(profile.currentGrade || profile.targetGrade || profile.struggles.length || profile.strengths.length || exams.length);

  return (
    <div style={tint(tutor.color)} className="tint animate-fade grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-8">
        <SessionStarter
          tutorId={tutor.id}
          tutorName={tutor.name}
          suggestions={suggestions}
          initialMode={initialMode}
          initialTopic={typeof query.topic === "string" ? query.topic.slice(0, 300) : undefined}
        />

        {active.length > 0 && <SessionList title="In progress" tutorId={tutor.id} sessions={active} />}
        {finished.length > 0 && <SessionList title="Finished" tutorId={tutor.id} sessions={finished} />}
        {sessions.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-sm text-ink-3">
            No sessions yet. Pick something above and {tutor.name} will start by finding out what you already know.
          </p>
        )}
      </div>

      <aside className="space-y-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Where you stand</h2>
            <Link href={`/app/tutors/${tutor.id}/profile`} className="inline-flex items-center gap-1 text-[0.8125rem] text-accent-ink hover:underline">
              Edit <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {hasProfile ? (
            <div className="mt-4 space-y-4">
              {(profile.currentGrade || profile.targetGrade) && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-sunken p-3">
                    <p className="text-xs text-ink-3">Now</p>
                    <p className="mt-0.5 truncate font-mono text-lg">{profile.currentGrade || "—"}</p>
                  </div>
                  <div className="rounded-xl bg-accent-soft p-3">
                    <p className="text-xs text-accent-ink/80">Target</p>
                    <p className="mt-0.5 truncate font-mono text-lg text-accent-ink">{profile.targetGrade || "—"}</p>
                  </div>
                </div>
              )}
              {exams.length > 0 && (
                <ul className="space-y-2">
                  {exams.slice(0, 3).map((exam) => (
                    <li key={exam.id} className="flex items-center gap-2.5 text-sm">
                      <CalendarDays className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
                      <span className="min-w-0 flex-1 truncate">{exam.name}</span>
                      <Badge tone={exam.days <= 7 ? "warn" : "neutral"}>{countdownLabel(exam.days)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              {profile.struggles.length > 0 && (
                <div>
                  <p className="eyebrow">Struggling with</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {profile.struggles.slice(0, 6).map((item) => (
                      <Badge key={item.id} tone={item.source === "tutor" ? "accent" : "bad"} className="max-w-full">
                        <span className="truncate">{item.text}</span>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {profile.strengths.length > 0 && (
                <div>
                  <p className="eyebrow">Doing well with</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {profile.strengths.slice(0, 6).map((item) => (
                      <Badge key={item.id} tone="good" className="max-w-full">
                        <span className="truncate">{item.text}</span>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 flex gap-3 text-[0.8125rem] leading-relaxed text-ink-3">
              <NotebookPen className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
              <p>
                {tutor.name} doesn&rsquo;t know anything about you yet. Add your grade, your weak spots and your next exam, and every
                session gets aimed at them.
              </p>
            </div>
          )}
        </Card>

        {stats.sessions > 0 && (
          <Card className="grid grid-cols-3 divide-x divide-line p-0 text-center">
            {[
              ["Sessions", String(stats.completed)],
              ["Graded", String(stats.asked)],
              ["Accuracy", stats.accuracy === null ? "—" : `${stats.accuracy}%`],
            ].map(([label, value]) => (
              <div key={label} className="px-2 py-4">
                <p className="font-mono text-xl">{value}</p>
                <p className="mt-0.5 text-xs text-ink-3">{label}</p>
              </div>
            ))}
          </Card>
        )}
      </aside>
    </div>
  );
}

function SessionList({ title, tutorId, sessions }: { title: string; tutorId: string; sessions: Awaited<ReturnType<typeof listSessions>> }) {
  return (
    <section>
      <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
      <Card className="mt-3 overflow-hidden">
        <ul className="divide-y divide-line">
          {sessions.map((session) => (
            <SessionRow
              key={session.id}
              href={`/app/tutors/${tutorId}/sessions/${session.id}`}
              sessionId={session.id}
              topic={session.topic}
              modeLabel={SESSION_MODES[session.mode].label}
              detail={progressLabel(session)}
              when={session.status === "completed" && session.completedAt ? shortDate(session.completedAt) : relativeTime(session.updatedAt)}
              active={session.status === "active"}
            />
          ))}
        </ul>
      </Card>
    </section>
  );
}
