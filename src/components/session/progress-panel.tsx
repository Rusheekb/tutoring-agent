import { Check, Flame, X } from "lucide-react";
import { FINAL_TEST_LENGTH, PLAN_LENGTH, type SessionMode, type SessionProgress } from "@/lib/catalog";
import { cn, percent } from "@/lib/utils";

export type SessionNotes = { struggles: string[]; strengths: string[]; resolved: string[] };

const DIAGNOSTIC_LENGTH = 3;

/** Where the session is right now, in a headline and a line of detail. */
export function describePhase(mode: SessionMode, progress: SessionProgress, studentTurns: number): { title: string; detail: string } {
  if (progress.phase === "done") {
    if (mode === "mastery" && progress.final.length) {
      const score = progress.final.filter((item) => item.correct).length;
      return { title: "Complete", detail: `Final test ${score}/${progress.final.length}` };
    }
    return { title: "Complete", detail: progress.asked ? `${progress.correct} of ${progress.asked} correct` : "Session closed" };
  }
  if (mode === "drill") return { title: "Drill", detail: progress.asked ? `${progress.correct} of ${progress.asked} correct` : "One question at a time" };
  if (mode === "open") return { title: "Open session", detail: "Ask anything on this topic" };
  if (progress.phase === "diagnostic") {
    const answered = Math.max(0, studentTurns - 1);
    return answered >= DIAGNOSTIC_LENGTH
      ? { title: "Building your plan", detail: "From your three answers" }
      : { title: "Finding out what you know", detail: `Question ${answered + 1} of ${DIAGNOSTIC_LENGTH}` };
  }
  if (progress.phase === "final") {
    const asked = Math.min(progress.final.length + 1, FINAL_TEST_LENGTH);
    return { title: "Final test", detail: `Question ${asked} of ${FINAL_TEST_LENGTH}` };
  }
  const current = progress.plan.findIndex((step) => step.status === "current");
  return { title: `Step ${current + 1} of ${PLAN_LENGTH}`, detail: progress.plan[current]?.title ?? "" };
}

/** Five segments: plan steps while learning, final-test answers once the test starts. */
export function ProgressSegments({ progress, className }: { progress: SessionProgress; className?: string }) {
  const inFinal = progress.phase === "final" || (progress.phase === "done" && progress.final.length > 0);
  return (
    <div className={cn("flex gap-1", className)} aria-hidden>
      {Array.from({ length: PLAN_LENGTH }, (_, index) => {
        const step = progress.plan[index];
        const answer = progress.final[index];
        const tone = inFinal
          ? answer
            ? answer.correct
              ? "bg-good"
              : "bg-bad"
            : "bg-accent/25"
          : step?.status === "done"
            ? "bg-accent"
            : step?.status === "current"
              ? "bg-accent/40"
              : "bg-line-strong/70";
        return <span key={index} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", tone)} />;
      })}
    </div>
  );
}

export function ProgressPanel({
  mode,
  progress,
  studentTurns,
  tutorName,
  notes,
  demo,
}: {
  mode: SessionMode;
  progress: SessionProgress;
  studentTurns: number;
  tutorName: string;
  notes: SessionNotes;
  demo: boolean;
}) {
  const phase = describePhase(mode, progress, studentTurns);
  const accuracy = percent(progress.correct, progress.asked);
  const diagnosticAnswered = Math.min(DIAGNOSTIC_LENGTH, Math.max(0, studentTurns - 1));
  const hasNotes = notes.struggles.length + notes.strengths.length + notes.resolved.length > 0;

  return (
    <div className="space-y-7 text-sm">
      <section>
        <p className="eyebrow">Now</p>
        <p className="mt-2 text-[1.0625rem] leading-snug font-semibold">{phase.title}</p>
        {phase.detail && <p className="mt-0.5 text-ink-2">{phase.detail}</p>}
        {mode === "mastery" && progress.phase === "diagnostic" && (
          <div className="mt-3 flex gap-1.5" aria-hidden>
            {Array.from({ length: DIAGNOSTIC_LENGTH }, (_, index) => (
              <span
                key={index}
                className={cn("size-2 rounded-full transition-colors duration-500", index < diagnosticAnswered ? "bg-accent" : "bg-line-strong")}
              />
            ))}
          </div>
        )}
      </section>

      {mode === "mastery" && (
        <section>
          <p className="eyebrow">Your plan</p>
          {progress.plan.length === 0 ? (
            <ol className="mt-3 space-y-2.5" aria-label="Plan not built yet">
              {Array.from({ length: PLAN_LENGTH }, (_, index) => (
                <li key={index} className="flex items-center gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong font-mono text-[0.6875rem] text-ink-3">
                    {index + 1}
                  </span>
                  <span className="h-2 rounded-full bg-sunken" style={{ width: `${[62, 78, 54, 70, 46][index]}%` }} />
                </li>
              ))}
              <li className="pt-1 text-[0.8125rem] text-ink-3">Built from your three diagnostic answers.</li>
            </ol>
          ) : (
            <ol className="mt-3 space-y-1">
              {progress.plan.map((step, index) => {
                const review = progress.reviewSteps.includes(index + 1);
                return (
                  <li
                    key={index}
                    className={cn(
                      "flex gap-3 rounded-xl px-2.5 py-2 transition-colors",
                      step.status === "current" && progress.phase === "learning" && "bg-accent-soft",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-px flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-[0.6875rem]",
                        step.status === "done"
                          ? "bg-accent text-accent-contrast"
                          : step.status === "current"
                            ? "border-[1.5px] border-accent text-accent-ink"
                            : "border border-line-strong text-ink-3",
                      )}
                    >
                      {step.status === "done" ? <Check className="size-3.5" strokeWidth={2.5} /> : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block leading-snug", step.status === "pending" ? "text-ink-2" : "font-medium text-ink")}>{step.title}</span>
                      {step.status === "current" && progress.phase === "learning" && (
                        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-ink-2">{step.objective}</span>
                      )}
                      {review && <span className="mt-0.5 block text-[0.8125rem] font-medium text-bad">Review this step</span>}
                      {!review && step.attempts > 1 && step.status !== "pending" && (
                        <span className="mt-0.5 block text-[0.8125rem] text-ink-3">{step.attempts} attempts</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      {mode === "mastery" && (progress.phase === "final" || progress.final.length > 0) && (
        <section>
          <p className="eyebrow">Final test</p>
          <div className="mt-3 flex gap-2">
            {Array.from({ length: FINAL_TEST_LENGTH }, (_, index) => {
              const answer = progress.final[index];
              return (
                <span
                  key={index}
                  aria-label={answer ? (answer.correct ? `Question ${index + 1}: correct` : `Question ${index + 1}: missed`) : `Question ${index + 1}: not answered`}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full font-mono text-[0.6875rem]",
                    answer ? (answer.correct ? "bg-good-soft text-good" : "bg-bad-soft text-bad") : "border border-line-strong text-ink-3",
                  )}
                >
                  {answer ? answer.correct ? <Check className="size-3.5" strokeWidth={2.5} /> : <X className="size-3.5" strokeWidth={2.5} /> : index + 1}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {mode !== "open" && (
        <section>
          <p className="eyebrow">Score</p>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            <Stat label="Accuracy" value={accuracy === null ? "–" : `${accuracy}%`} />
            <Stat label="Answered" value={String(progress.asked)} />
            <Stat
              label="Streak"
              value={
                <span className="inline-flex items-center gap-1">
                  {progress.streak}
                  {progress.streak >= 3 && <Flame className="size-3.5 text-warn" />}
                </span>
              }
            />
          </dl>
        </section>
      )}

      {progress.missed.length > 0 && (
        <section>
          <p className="eyebrow">Missed at least once</p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {progress.missed.map((concept) => (
              <li key={concept} className="rounded-full border border-line bg-surface px-2.5 py-1 text-[0.8125rem] text-ink-2">
                {concept}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasNotes && (
        <section>
          <p className="eyebrow">{tutorName} noted</p>
          <ul className="mt-3 space-y-2 text-[0.8125rem] leading-snug">
            {notes.struggles.map((text) => (
              <Note key={`s-${text}`} tone="bg-bad" label="Struggling with" text={text} />
            ))}
            {notes.strengths.map((text) => (
              <Note key={`g-${text}`} tone="bg-good" label="Strong at" text={text} />
            ))}
            {notes.resolved.map((text) => (
              <Note key={`r-${text}`} tone="bg-accent" label="No longer a struggle" text={text} />
            ))}
          </ul>
          <p className="mt-2.5 text-[0.75rem] text-ink-3">Saved to what {tutorName} knows about you.</p>
        </section>
      )}

      {demo && progress.phase !== "done" && (
        <section className="rounded-xl border border-warn/25 bg-warn-soft px-3.5 py-3 text-[0.8125rem] leading-relaxed text-warn">
          <span className="font-medium">Demo mode.</span> Type <code className="font-mono">next</code> to simulate a correct answer, anything else to
          simulate a miss{mode === "mastery" ? "" : <>, and <code className="font-mono">done</code> to finish</>}.
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <dt className="text-[0.6875rem] text-ink-3">{label}</dt>
      <dd className="mt-0.5 font-mono text-[0.9375rem] font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function Note({ tone, label, text }: { tone: string; label: string; text: string }) {
  return (
    <li className="flex gap-2.5">
      <span className={cn("mt-[0.45em] size-1.5 shrink-0 rounded-full", tone)} aria-hidden />
      <span>
        <span className="text-ink-3">{label}:</span> {text}
      </span>
    </li>
  );
}
