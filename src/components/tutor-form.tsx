"use client";

import { ArrowRight, Check } from "lucide-react";
import { useState, useTransition } from "react";
import { createTutor, updateTutor } from "@/actions/tutors";
import { ICONS, TutorMark, tint } from "@/components/tutor-mark";
import { Button } from "@/components/ui/button";
import { Badge, Card, Spinner } from "@/components/ui/card";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { TagInput } from "@/components/ui/tag-input";
import {
  EMPTY_PROFILE,
  LEVELS,
  STRICTNESS,
  STRICTNESS_KEYS,
  TEACHING_STYLES,
  TEACHING_STYLE_KEYS,
  TUTOR_COLORS,
  TUTOR_COLOR_KEYS,
  TUTOR_ICONS,
  type LearnerProfile,
  type Strictness,
  type TeachingStyle,
  type TutorIcon,
} from "@/lib/catalog";
import { cn } from "@/lib/utils";
import type { TutorInput } from "@/lib/validation";

const SUBJECTS: { label: string; icon: TutorIcon }[] = [
  { label: "Calculus", icon: "sigma" },
  { label: "Statistics", icon: "chart" },
  { label: "Physics", icon: "atom" },
  { label: "Chemistry", icon: "flask" },
  { label: "Biology", icon: "dna" },
  { label: "Computer Science", icon: "code" },
  { label: "History", icon: "landmark" },
  { label: "Literature", icon: "book" },
  { label: "Spanish", icon: "languages" },
  { label: "Economics", icon: "scale" },
];

const NAMES = ["Sage", "Atlas", "Nova", "Juno", "Orion", "Iris"];

const VOICE: Record<TeachingStyle, string> = {
  strict: "“Not yet. You dropped the negative. Try this one instead.”",
  socratic: "“Not yet. What happens to the sign when you distribute?”",
  mentor: "“Not yet, but your setup was right. Look again at the sign.”",
  sprint: "“Not yet. Sign errors cost easy marks. Again, 20 seconds.”",
};

const DEFAULTS: TutorInput = {
  name: "",
  subject: "",
  course: "",
  level: "",
  icon: "sigma",
  color: "ultramarine",
  style: "strict",
  strictness: "exact",
  instructions: "",
};

export function TutorForm({ tutorId, initial }: { tutorId?: string; initial?: TutorInput }) {
  const editing = Boolean(tutorId);
  const [tutor, setTutor] = useState<TutorInput>(initial ?? DEFAULTS);
  const [profile, setProfile] = useState<LearnerProfile>(EMPTY_PROFILE);
  const [exam, setExam] = useState({ name: "", date: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof TutorInput>(key: K, value: TutorInput[K]) => {
    setTutor((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    startTransition(async () => {
      const exams = exam.name.trim() && exam.date ? [{ id: "first", name: exam.name.trim(), date: exam.date }] : [];
      const result = tutorId ? await updateTutor(tutorId, tutor) : await createTutor({ tutor, profile: { ...profile, exams } });
      if (!result) return;
      if (result.ok) setSaved(true);
      else setErrors(result.errors);
    });
  }

  return (
    <form onSubmit={submit} className="grid items-start gap-10 lg:grid-cols-[1fr_21rem]" noValidate>
      <div className="min-w-0 space-y-6">
        <Section number="1" title="The class" description="What is this tutor for?">
          <Field label="Subject" htmlFor="subject" error={errors.subject}>
            <Input
              id="subject"
              value={tutor.subject}
              onChange={(event) => set("subject", event.target.value)}
              placeholder="e.g. Organic Chemistry"
              maxLength={60}
              aria-invalid={Boolean(errors.subject)}
            />
          </Field>
          {!editing && (
            <div className="flex flex-wrap gap-1.5">
              {SUBJECTS.map((subject) => (
                <button
                  key={subject.label}
                  type="button"
                  onClick={() => setTutor((current) => ({ ...current, subject: subject.label, icon: subject.icon }))}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[0.8125rem] transition-colors",
                    tutor.subject === subject.label ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink",
                  )}
                >
                  {subject.label}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Course" htmlFor="course" optional error={errors.course}>
              <Input id="course" value={tutor.course} onChange={(event) => set("course", event.target.value)} placeholder="e.g. CHEM 2420" maxLength={80} />
            </Field>
            <Field label="Level" htmlFor="level" optional>
              <Select id="level" value={tutor.level} onChange={(event) => set("level", event.target.value as TutorInput["level"])}>
                <option value="">Choose a level</option>
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Section>

        <Section number="2" title="Identity" description="A name and a look, so you can tell your tutors apart at a glance.">
          <Field label="Tutor name" htmlFor="name" error={errors.name}>
            <Input
              id="name"
              value={tutor.name}
              onChange={(event) => set("name", event.target.value)}
              placeholder="e.g. Sage"
              maxLength={40}
              aria-invalid={Boolean(errors.name)}
            />
          </Field>
          {!editing && (
            <div className="flex flex-wrap gap-1.5">
              {NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => set("name", name)}
                  className="rounded-full border border-line-strong px-3 py-1 text-[0.8125rem] text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Colour</legend>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {TUTOR_COLOR_KEYS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => set("color", color)}
                  aria-label={TUTOR_COLORS[color].label}
                  aria-pressed={tutor.color === color}
                  style={tint(color)}
                  className={cn(
                    "tint inline-flex size-9 items-center justify-center rounded-full bg-accent text-accent-contrast ring-offset-2 ring-offset-surface transition-transform hover:scale-110",
                    tutor.color === color && "ring-2 ring-accent",
                  )}
                >
                  {tutor.color === color && <Check className="size-4" strokeWidth={2.5} />}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Icon</legend>
            <div className="mt-2 grid grid-cols-8 gap-2 sm:max-w-md">
              {TUTOR_ICONS.map((icon) => {
                const Icon = ICONS[icon];
                return (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => set("icon", icon)}
                    aria-label={`${icon} icon`}
                    aria-pressed={tutor.icon === icon}
                    className={cn(
                      "inline-flex aspect-square items-center justify-center rounded-xl border transition-colors",
                      tutor.icon === icon ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink",
                    )}
                  >
                    <Icon className="size-[1.125rem]" strokeWidth={1.75} />
                  </button>
                );
              })}
            </div>
          </fieldset>
        </Section>

        <Section number="3" title="Teaching style" description="Every tutor tests you after each step. This sets how they sound while doing it.">
          <Choices
            legend="Personality"
            options={TEACHING_STYLE_KEYS.map((key) => ({ key, ...TEACHING_STYLES[key] }))}
            value={tutor.style}
            onChange={(value) => set("style", value as TeachingStyle)}
          />
          <Choices
            legend="How strictly should answers be graded?"
            columns={3}
            options={STRICTNESS_KEYS.map((key) => ({ key, ...STRICTNESS[key] }))}
            value={tutor.strictness}
            onChange={(value) => set("strictness", value as Strictness)}
          />
          <Field
            label="Anything else this tutor should always do?"
            htmlFor="instructions"
            optional
            hint="For example: “Use basketball analogies”, “My professor wants answers in exact form, never decimals”."
            error={errors.instructions}
          >
            <Textarea id="instructions" value={tutor.instructions} onChange={(event) => set("instructions", event.target.value)} maxLength={1000} rows={3} />
          </Field>
        </Section>

        {!editing && (
          <Section
            number="4"
            title="About you"
            description="Optional, and you can change all of it later. The more your tutor knows, the better it aims."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Current grade" htmlFor="currentGrade" optional>
                <Input
                  id="currentGrade"
                  value={profile.currentGrade}
                  onChange={(event) => setProfile({ ...profile, currentGrade: event.target.value })}
                  placeholder="e.g. B- or 78%"
                  maxLength={24}
                />
              </Field>
              <Field label="Target grade" htmlFor="targetGrade" optional>
                <Input
                  id="targetGrade"
                  value={profile.targetGrade}
                  onChange={(event) => setProfile({ ...profile, targetGrade: event.target.value })}
                  placeholder="e.g. A"
                  maxLength={24}
                />
              </Field>
            </div>
            <Field label="What are you struggling with?" optional>
              <TagInput
                label="Struggles"
                tone="bad"
                items={profile.struggles}
                onChange={(struggles) => setProfile({ ...profile, struggles })}
                placeholder="Type one and press Enter"
              />
            </Field>
            <Field label="What's going well?" optional>
              <TagInput
                label="Strengths"
                tone="good"
                items={profile.strengths}
                onChange={(strengths) => setProfile({ ...profile, strengths })}
                placeholder="Type one and press Enter"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
              <Field label="Next exam or deadline" htmlFor="examName" optional>
                <Input id="examName" value={exam.name} onChange={(event) => setExam({ ...exam, name: event.target.value })} placeholder="e.g. Midterm 2" maxLength={80} />
              </Field>
              <Field label="Date" htmlFor="examDate" optional>
                <Input id="examDate" type="date" value={exam.date} onChange={(event) => setExam({ ...exam, date: event.target.value })} />
              </Field>
            </div>
          </Section>
        )}

        <FormError message={errors.form} />
        <div className="flex items-center gap-4 lg:hidden">
          <SubmitButton editing={editing} pending={pending} />
          {saved && <SavedNote />}
        </div>
      </div>

      {/* Live preview */}
      <aside className="top-24 lg:sticky">
        <p className="eyebrow mb-3">Preview</p>
        <Card style={tint(tutor.color)} className="tint overflow-hidden">
          <div className="bg-accent-soft p-6">
            <div className="flex items-start justify-between">
              <TutorMark icon={tutor.icon} color={tutor.color} size="xl" />
              <Badge tone="accent" className="bg-surface/70">
                {TEACHING_STYLES[tutor.style].label}
              </Badge>
            </div>
            <p className="mt-5 truncate text-2xl font-semibold">{tutor.name || "Your tutor"}</p>
            <p className="truncate text-sm text-ink-2">{[tutor.course || tutor.subject || "Subject", tutor.level].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="space-y-3 p-6">
            <p className="text-[0.9375rem] leading-relaxed text-ink-2 italic">{VOICE[tutor.style]}</p>
            <p className="text-[0.8125rem] text-ink-3">
              Grades <span className="font-medium text-ink-2">{STRICTNESS[tutor.strictness].label.toLowerCase()}</span>:{" "}
              {STRICTNESS[tutor.strictness].blurb.toLowerCase()}
            </p>
          </div>
        </Card>
        <div className="mt-5 hidden items-center gap-4 lg:flex">
          <SubmitButton editing={editing} pending={pending} />
          {saved && <SavedNote />}
        </div>
      </aside>
    </form>
  );
}

function SubmitButton({ editing, pending }: { editing: boolean; pending: boolean }) {
  return (
    <Button type="submit" size="lg" disabled={pending} className={editing ? "" : "w-full lg:w-auto lg:flex-1"}>
      {pending && <Spinner />}
      {editing ? "Save changes" : "Create tutor"}
      {!editing && !pending && <ArrowRight />}
    </Button>
  );
}

function SavedNote() {
  return (
    <span role="status" className="animate-fade inline-flex items-center gap-1.5 text-sm text-good">
      <Check className="size-4" /> Saved
    </span>
  );
}

function Section({ number, title, description, children }: { number: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="p-6 sm:p-7">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-xs text-ink-3">0{number}</span>
        <div>
          <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-ink-2">{description}</p>
        </div>
      </div>
      <div className="mt-6 space-y-5">{children}</div>
    </Card>
  );
}

function Choices({
  legend,
  options,
  value,
  onChange,
  columns = 2,
}: {
  legend: string;
  options: { key: string; label: string; blurb: string }[];
  value: string;
  onChange: (key: string) => void;
  columns?: 2 | 3;
}) {
  return (
    <fieldset>
      <legend className="text-[0.8125rem] font-medium">{legend}</legend>
      <div className={cn("mt-2 grid gap-2.5", columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {options.map((option) => {
          const selected = option.key === value;
          return (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.key)}
              className={cn(
                "rounded-xl border p-3.5 text-left transition-[border-color,box-shadow,background-color]",
                selected ? "border-accent bg-accent-soft/60 ring-4 ring-accent/10" : "border-line-strong hover:border-ink-3",
              )}
            >
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                {option.label}
                <span
                  className={cn(
                    "inline-flex size-4 shrink-0 items-center justify-center rounded-full border",
                    selected ? "border-accent bg-accent text-accent-contrast" : "border-line-strong",
                  )}
                >
                  {selected && <Check className="size-2.5" strokeWidth={3.5} />}
                </span>
              </span>
              <span className="mt-1 block text-[0.8125rem] leading-snug text-ink-2">{option.blurb}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
