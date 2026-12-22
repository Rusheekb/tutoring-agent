import { ArrowRight, CalendarDays, Flame, GraduationCap, Plus, Target, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewTutorCard, TutorCard } from "@/components/tutor-card";
import { TutorMark, tint } from "@/components/tutor-mark";
import { LinkButton } from "@/components/ui/button";
import { Badge, Card, Skeleton } from "@/components/ui/card";
import { firstName, requireUser } from "@/lib/auth";
import { SESSION_MODES } from "@/lib/catalog";
import { groupByTutor, listSessions, listTutors, progressLabel, statsFor, upcomingExams } from "@/lib/data";
import { activeDays, streakFrom } from "@/lib/limits";
import { countdownLabel, percent, relativeTime, shortDate, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Your tutors" };

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-12">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  const user = await requireUser();
  const [tutors, sessions, days] = await Promise.all([listTutors(user.id), listSessions(user.id), activeDays(user.id)]);

  if (tutors.length === 0) return <Welcome name={firstName(user.name)} />;

  const bySession = groupByTutor(sessions);
  const tutorById = new Map(tutors.map((tutor) => [tutor.id, tutor]));
  const overall = statsFor(sessions);
  const streak = streakFrom(days);
  const inProgress = sessions.filter((session) => session.status === "active").slice(0, 3);
  const exams = upcomingExams(tutors).slice(0, 4);
  const focus = tutors
    .flatMap((tutor) => tutor.profile.struggles.map((item) => ({ tutor, item })))
    .sort((a, b) => b.item.addedAt - a.item.addedAt)
    .slice(0, 4);

  return (
    <div className="animate-fade">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{shortDate(new Date())}</p>
          <h1 className="display mt-2 text-4xl sm:text-5xl">Good to see you, {firstName(user.name)}.</h1>
        </div>
        <LinkButton href="/app/tutors/new">
          <Plus /> New tutor
        </LinkButton>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Flame} label="Day streak" value={String(streak)} hint={streak ? "Keep it alive today" : "Study today to start one"} />
        <Stat icon={GraduationCap} label="Sessions completed" value={String(overall.completed)} hint={`${overall.sessions} started`} />
        <Stat icon={Target} label="Answers graded" value={String(overall.asked)} hint={`${overall.correct} correct`} />
        <Stat
          icon={TrendingUp}
          label="Accuracy"
          value={overall.accuracy === null ? "—" : `${overall.accuracy}%`}
          hint={overall.accuracy === null ? "Answer a question to see it" : "Across every tutor"}
        />
      </dl>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-10">
          {inProgress.length > 0 && (
            <section>
              <h2 className="text-[0.9375rem] font-semibold">Pick up where you left off</h2>
              <div className="mt-3 space-y-2.5">
                {inProgress.map((session) => {
                  const tutor = tutorById.get(session.tutorId);
                  if (!tutor) return null;
                  return (
                    <Link
                      key={session.id}
                      href={`/app/tutors/${tutor.id}/sessions/${session.id}`}
                      style={tint(tutor.color)}
                      className="tint group flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow] hover:border-accent-line hover:shadow-lift"
                    >
                      <TutorMark icon={tutor.icon} color={tutor.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{session.topic}</p>
                        <p className="truncate text-[0.8125rem] text-ink-3">
                          {tutor.name} · {SESSION_MODES[session.mode].label} · {progressLabel(session)} · {relativeTime(session.updatedAt)}
                        </p>
                      </div>
                      <span className="hidden items-center gap-1.5 text-sm font-medium text-accent-ink sm:inline-flex">
                        Continue <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-[0.9375rem] font-semibold">Your tutors</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {tutors.map((tutor) => (
                <TutorCard key={tutor.id} tutor={tutor} stats={statsFor(bySession.get(tutor.id) ?? [])} />
              ))}
              <NewTutorCard />
            </div>
          </section>
        </div>

        <aside className="space-y-8">
          <section>
            <h2 className="text-[0.9375rem] font-semibold">Coming up</h2>
            {exams.length ? (
              <Card className="mt-3 divide-y divide-line">
                {exams.map((exam) => (
                  <Link
                    key={`${exam.tutor.id}-${exam.name}-${exam.date}`}
                    href={`/app/tutors/${exam.tutor.id}?mode=drill&topic=${encodeURIComponent(`Review for ${exam.name}`)}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-sunken/60"
                  >
                    <TutorMark icon={exam.tutor.icon} color={exam.tutor.color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{exam.name}</p>
                      <p className="truncate text-xs text-ink-3">
                        {exam.tutor.course || exam.tutor.subject} · {shortDate(exam.date)}
                      </p>
                    </div>
                    <Badge tone={exam.days <= 7 ? "warn" : "neutral"}>{countdownLabel(exam.days)}</Badge>
                  </Link>
                ))}
              </Card>
            ) : (
              <EmptyNote icon={CalendarDays}>Add an exam date to a tutor&rsquo;s profile and it will plan around it.</EmptyNote>
            )}
          </section>

          <section>
            <h2 className="text-[0.9375rem] font-semibold">Worth a session</h2>
            {focus.length ? (
              <div className="mt-3 space-y-2">
                {focus.map(({ tutor, item }) => (
                  <Link
                    key={`${tutor.id}-${item.id}`}
                    href={`/app/tutors/${tutor.id}?mode=mastery&topic=${encodeURIComponent(item.text)}`}
                    style={tint(tutor.color)}
                    className="tint group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-card transition-colors hover:border-accent-line"
                  >
                    <span className="size-2 shrink-0 rounded-full bg-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{truncate(item.text, 60)}</span>
                      <span className="block truncate text-xs text-ink-3">
                        {tutor.name}
                        {item.source === "tutor" ? " noticed this" : ""}
                      </span>
                    </span>
                    <ArrowRight className="size-3.5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyNote icon={Target}>Tell a tutor what you&rsquo;re struggling with and it shows up here as a one-tap session.</EmptyNote>
            )}
          </section>

          {overall.asked > 0 && (
            <p className="text-[0.8125rem] leading-relaxed text-ink-3">
              {percent(overall.correct, overall.asked)}% of your {overall.asked} graded answer{overall.asked === 1 ? " was" : "s were"} right. Every
              attempt counts, including the ones you had to retry.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Flame; label: string; value: string; hint: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <dt className="flex items-center gap-2 text-[0.8125rem] text-ink-2">
        <Icon className="size-4 text-ink-3" strokeWidth={1.75} /> {label}
      </dt>
      <dd className="mt-2.5 font-mono text-3xl tracking-tight">{value}</dd>
      <p className="mt-1 truncate text-xs text-ink-3">{hint}</p>
    </Card>
  );
}

function EmptyNote({ icon: Icon, children }: { icon: typeof Flame; children: React.ReactNode }) {
  return (
    <div className="mt-3 flex gap-3 rounded-2xl border border-dashed border-line-strong p-4 text-[0.8125rem] leading-relaxed text-ink-3">
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      <p>{children}</p>
    </div>
  );
}

function Welcome({ name }: { name: string }) {
  return (
    <div className="animate-rise mx-auto max-w-xl py-10 text-center sm:py-20">
      <div className="mx-auto flex w-fit -space-x-3">
        <TutorMark icon="sigma" color="ultramarine" size="lg" className="-rotate-6 ring-4 ring-paper" />
        <TutorMark icon="flask" color="moss" size="lg" className="z-10 -translate-y-2 ring-4 ring-paper" />
        <TutorMark icon="landmark" color="amber" size="lg" className="rotate-6 ring-4 ring-paper" />
      </div>
      <h1 className="display mt-8 text-5xl">Welcome, {name}.</h1>
      <p className="mx-auto mt-4 max-w-md text-[1.0625rem] leading-relaxed text-ink-2">
        Start with the class that worries you most. Give it a tutor, tell that tutor where you stand, and run your first
        session.
      </p>
      <LinkButton href="/app/tutors/new" size="lg" className="mt-8">
        Build your first tutor <ArrowRight />
      </LinkButton>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-3 h-12 w-80 max-w-full" />
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-28 rounded-2xl" />
        ))}
      </div>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:max-w-[calc(100%-22.5rem)]">
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}
