import { ArrowRight, CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { TutorMark, tint } from "@/components/tutor-mark";
import { Badge } from "@/components/ui/card";
import type { Tutor } from "@/db/schema";
import { TEACHING_STYLES } from "@/lib/catalog";
import { progressLabel, type TutorStats } from "@/lib/data";
import { countdownLabel, daysUntil, truncate } from "@/lib/utils";

export function TutorCard({ tutor, stats }: { tutor: Tutor; stats: TutorStats }) {
  const { profile } = tutor;
  const nextExam = profile.exams
    .map((exam) => ({ ...exam, days: daysUntil(exam.date) }))
    .filter((exam): exam is typeof exam & { days: number } => exam.days !== null && exam.days >= 0)
    .sort((a, b) => a.days - b.days)[0];

  return (
    <Link
      href={`/app/tutors/${tutor.id}`}
      style={tint(tutor.color)}
      className="tint group relative flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-accent-line hover:shadow-lift"
    >
      <div className="flex items-start justify-between gap-3">
        <TutorMark icon={tutor.icon} color={tutor.color} size="lg" />
        <Badge tone="accent">{TEACHING_STYLES[tutor.style].label}</Badge>
      </div>
      <h3 className="mt-4 truncate text-lg font-semibold">{tutor.name}</h3>
      <p className="truncate text-sm text-ink-2">{tutor.course || tutor.subject}</p>

      <div className="mt-4 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.8125rem]">
        {(profile.currentGrade || profile.targetGrade) && (
          <span className="inline-flex items-center gap-1.5 font-mono">
            <span className="text-ink-2">{profile.currentGrade || "?"}</span>
            <ArrowRight className="size-3 text-ink-3" />
            <span className="font-medium text-accent-ink">{profile.targetGrade || "?"}</span>
          </span>
        )}
        {nextExam && (
          <span className={`inline-flex items-center gap-1.5 ${nextExam.days <= 7 ? "text-warn" : "text-ink-3"}`}>
            <CalendarDays className="size-3.5" />
            {truncate(nextExam.name, 18)} {countdownLabel(nextExam.days)}
          </span>
        )}
        {!profile.currentGrade && !profile.targetGrade && !nextExam && <span className="text-ink-3">No profile yet. Tell {tutor.name} about you.</span>}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[0.8125rem] text-ink-3">
        {stats.active ? (
          <span className="min-w-0 truncate">
            <span className="mr-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-accent" />
            {truncate(stats.active.topic, 26)} · {progressLabel(stats.active)}
          </span>
        ) : (
          <span>
            {stats.sessions === 0 ? "No sessions yet" : `${stats.completed} session${stats.completed === 1 ? "" : "s"} done`}
            {stats.accuracy !== null && ` · ${stats.accuracy}% correct`}
          </span>
        )}
        <ArrowRight className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
      </div>
    </Link>
  );
}

export function NewTutorCard() {
  return (
    <Link
      href="/app/tutors/new"
      className="group flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong p-5 text-center transition-colors hover:border-ink-3 hover:bg-surface"
    >
      <span className="inline-flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-2 shadow-card transition-transform group-hover:scale-105">
        <Plus className="size-5" />
      </span>
      <p className="mt-3 text-sm font-medium">New tutor</p>
      <p className="mt-0.5 text-[0.8125rem] text-ink-3">One for each class</p>
    </Link>
  );
}
