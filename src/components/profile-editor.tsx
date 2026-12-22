"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { saveProfile } from "@/actions/tutors";
import { Button } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { TagInput } from "@/components/ui/tag-input";
import { PROFILE_LIMITS, type LearnerProfile } from "@/lib/catalog";

const makeId = () => Math.random().toString(36).slice(2, 12);

export function ProfileEditor({ tutorId, tutorName, initial }: { tutorId: string; tutorName: string; initial: LearnerProfile }) {
  const [profile, setProfile] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [justSaved, setJustSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(profile) !== JSON.stringify(baseline);

  // When the stored profile changes underneath us (a save landing, or the tutor adding a note
  // from a session in another tab), take it on, unless that would discard edits in progress.
  const incoming = JSON.stringify(initial);
  const [seen, setSeen] = useState(incoming);
  if (incoming !== seen) {
    setSeen(incoming);
    if (!dirty) {
      setProfile(initial);
      setBaseline(initial);
    }
  }

  const update = (patch: Partial<LearnerProfile>) => {
    setProfile((current) => ({ ...current, ...patch }));
    setJustSaved(false);
  };

  function save() {
    setErrors({});
    // Rows left blank are dropped rather than rejected.
    const cleaned: LearnerProfile = {
      ...profile,
      exams: profile.exams.filter((exam) => exam.name.trim() && exam.date),
      scores: profile.scores.filter((score) => score.label.trim() && score.score.trim()),
    };
    startTransition(async () => {
      const result = await saveProfile(tutorId, cleaned);
      if (result.ok) {
        setProfile(cleaned);
        setBaseline(cleaned);
        setJustSaved(true);
      } else {
        setErrors(Object.keys(result.errors).length ? { form: Object.values(result.errors)[0] } : {});
      }
    });
  }

  return (
    <div className="grid items-start gap-8 pb-24 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-6">
        <Block title="Where you stand" description="Your grade today and the one you're working toward.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current grade" htmlFor="currentGrade" optional>
              <Input id="currentGrade" value={profile.currentGrade} onChange={(event) => update({ currentGrade: event.target.value })} placeholder="e.g. B- or 78%" maxLength={24} />
            </Field>
            <Field label="Target grade" htmlFor="targetGrade" optional>
              <Input id="targetGrade" value={profile.targetGrade} onChange={(event) => update({ targetGrade: event.target.value })} placeholder="e.g. A" maxLength={24} />
            </Field>
          </div>
          <Field label="What are you working toward?" htmlFor="goal" optional>
            <Input id="goal" value={profile.goal} onChange={(event) => update({ goal: event.target.value })} placeholder="e.g. A 5 on the AP exam in May" maxLength={200} />
          </Field>
        </Block>

        <Block title="Struggling with" description={`Be specific. ${tutorName} adds to this list when it sees you miss the same idea twice.`}>
          <TagInput
            label="Struggles"
            tone="bad"
            tutorName={tutorName}
            items={profile.struggles}
            onChange={(struggles) => update({ struggles })}
            placeholder="e.g. Sign errors when distributing negatives"
          />
        </Block>

        <Block title="Doing well with" description="Your tutor builds new ideas on top of the ones you already own.">
          <TagInput
            label="Strengths"
            tone="good"
            tutorName={tutorName}
            items={profile.strengths}
            onChange={(strengths) => update({ strengths })}
            placeholder="e.g. Factoring quadratics"
          />
        </Block>

        <Block title="Exams and deadlines" description="With a date on the calendar, sessions prioritise what will be tested.">
          <div className="space-y-2.5">
            {profile.exams.map((exam, index) => (
              <div key={exam.id} className="flex flex-wrap gap-2 sm:flex-nowrap">
                <Input
                  aria-label="Exam name"
                  value={exam.name}
                  onChange={(event) => update({ exams: profile.exams.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)) })}
                  placeholder="e.g. Midterm 2"
                  maxLength={80}
                  className="min-w-0 basis-full sm:flex-1 sm:basis-0"
                />
                <Input
                  aria-label="Exam date"
                  type="date"
                  value={exam.date}
                  onChange={(event) => update({ exams: profile.exams.map((item, i) => (i === index ? { ...item, date: event.target.value } : item)) })}
                  className="min-w-0 flex-1 sm:w-44 sm:flex-none"
                />
                <RemoveButton label={`Remove ${exam.name || "exam"}`} onClick={() => update({ exams: profile.exams.filter((_, i) => i !== index) })} />
              </div>
            ))}
          </div>
          {profile.exams.length < PROFILE_LIMITS.exams && (
            <AddButton onClick={() => update({ exams: [...profile.exams, { id: makeId(), name: "", date: "" }] })}>Add an exam</AddButton>
          )}
        </Block>

        <Block title="Recent results" description="Quiz and test scores show your tutor which way things are heading.">
          <div className="space-y-2.5">
            {profile.scores.map((score, index) => (
              <div key={score.id} className="flex gap-2">
                <Input
                  aria-label="What was graded"
                  value={score.label}
                  onChange={(event) => update({ scores: profile.scores.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)) })}
                  placeholder="e.g. Unit 6 quiz"
                  maxLength={80}
                  className="min-w-0 flex-1"
                />
                <Input
                  aria-label="Score"
                  value={score.score}
                  onChange={(event) => update({ scores: profile.scores.map((item, i) => (i === index ? { ...item, score: event.target.value } : item)) })}
                  placeholder="62%"
                  maxLength={24}
                  className="w-24 shrink-0 font-mono"
                />
                <Input
                  aria-label="Date"
                  type="date"
                  value={score.date}
                  onChange={(event) => update({ scores: profile.scores.map((item, i) => (i === index ? { ...item, date: event.target.value } : item)) })}
                  className="hidden w-44 shrink-0 sm:block"
                />
                <RemoveButton label={`Remove ${score.label || "result"}`} onClick={() => update({ scores: profile.scores.filter((_, i) => i !== index) })} />
              </div>
            ))}
          </div>
          {profile.scores.length < PROFILE_LIMITS.scores && (
            <AddButton onClick={() => update({ scores: [...profile.scores, { id: makeId(), label: "", score: "", date: "" }] })}>Add a result</AddButton>
          )}
        </Block>

        <Block title="Anything else" description="How your teacher grades, what the syllabus covers, how you learn best. Paste whatever helps.">
          <Textarea
            aria-label="Notes for your tutor"
            value={profile.notes}
            onChange={(event) => update({ notes: event.target.value })}
            maxLength={PROFILE_LIMITS.notes}
            rows={6}
            placeholder={"e.g. Exams are free-response and no calculators are allowed. We're on chapter 7 of Stewart."}
          />
          <p className="text-right font-mono text-xs text-ink-3">
            {profile.notes.length}/{PROFILE_LIMITS.notes}
          </p>
        </Block>
      </div>

      <aside className="top-24 hidden lg:sticky lg:block">
        <Card className="p-5 text-[0.8125rem] leading-relaxed text-ink-2">
          <p className="font-medium text-ink">How {tutorName} uses this</p>
          <ul className="mt-3 space-y-2.5">
            <li>Diagnostic questions are aimed at your weak spots.</li>
            <li>Examples are built from what you already do well.</li>
            <li>Difficulty is pitched at the gap between your grade and your target.</li>
            <li>Changes reach sessions already in progress on your next message.</li>
          </ul>
        </Card>
      </aside>

      {/* Save bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-4">
        <div className="pointer-events-auto flex items-center gap-4 rounded-full border border-line bg-surface/95 py-2 pr-2 pl-5 shadow-float backdrop-blur">
          <span role="status" className="text-sm text-ink-2">
            {justSaved && !dirty ? (
              <span className="inline-flex items-center gap-1.5 text-good">
                <Check className="size-4" /> Saved. {tutorName} is up to date.
              </span>
            ) : dirty ? (
              "You have unsaved changes"
            ) : (
              "Everything is saved"
            )}
          </span>
          <Button variant="accent" onClick={save} disabled={!dirty || pending}>
            {pending && <Spinner />} Save
          </Button>
        </div>
      </div>
      {errors.form && (
        <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4">
          <FormError message={errors.form} />
        </div>
      )}
    </div>
  );
}

function Block({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="p-6 sm:p-7">
      <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
      <p className="mt-0.5 text-sm text-ink-2">{description}</p>
      <div className="mt-5 space-y-4">{children}</div>
    </Card>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3.5 py-1.5 text-[0.8125rem] text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
    >
      <Plus className="size-3.5" /> {children}
    </button>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-3 transition-colors hover:bg-bad-soft hover:text-bad"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
