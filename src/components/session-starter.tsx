"use client";

import { ArrowRight, MessageCircleQuestion, Target, Zap } from "lucide-react";
import { useState, useTransition } from "react";
import { startStudySession } from "@/actions/sessions";
import { Button } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";
import { FormError } from "@/components/ui/field";
import { SESSION_MODES, SESSION_MODE_KEYS, type SessionMode } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const MODE_ICONS = { mastery: Target, drill: Zap, open: MessageCircleQuestion } as const;

export function SessionStarter({
  tutorId,
  tutorName,
  suggestions,
  initialMode,
  initialTopic,
}: {
  tutorId: string;
  tutorName: string;
  suggestions: { label: string; topic: string; mode: SessionMode }[];
  initialMode?: SessionMode;
  initialTopic?: string;
}) {
  const [mode, setMode] = useState<SessionMode>(initialMode ?? "mastery");
  const [topic, setTopic] = useState(initialTopic ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    startTransition(async () => {
      const result = await startStudySession(tutorId, { mode, topic });
      if (result && !result.ok) setErrors(result.errors);
    });
  }

  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={submit}>
        <div role="radiogroup" aria-label="Session type" className="grid gap-2.5 sm:grid-cols-3">
          {SESSION_MODE_KEYS.map((key) => {
            const Icon = MODE_ICONS[key];
            const selected = mode === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setMode(key)}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-[border-color,box-shadow,background-color]",
                  selected ? "border-accent bg-accent-soft/60 ring-4 ring-accent/10" : "border-line-strong hover:border-ink-3",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Icon className={cn("size-4", selected ? "text-accent" : "text-ink-3")} strokeWidth={1.75} />
                  {SESSION_MODES[key].label}
                </span>
                <span className="mt-1 block text-[0.8125rem] leading-snug text-ink-2">{SESSION_MODES[key].tagline}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-3">{SESSION_MODES[mode].blurb}</p>

        <label htmlFor="topic" className="mt-6 block text-[1.0625rem] font-semibold">
          {SESSION_MODES[mode].prompt}
        </label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <input
            id="topic"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder={SESSION_MODES[mode].placeholder}
            maxLength={300}
            autoComplete="off"
            aria-invalid={Boolean(errors.topic)}
            className="h-12 min-w-0 shrink-0 rounded-full border border-line-strong sm:flex-1 bg-surface px-5 text-[0.9375rem] shadow-card outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ink-3 focus:border-accent focus:ring-4 focus:ring-accent/15 aria-invalid:border-bad"
          />
          <Button type="submit" variant="accent" size="lg" disabled={pending || topic.trim().length < 2}>
            {pending ? <Spinner /> : null}
            Start with {tutorName}
            {!pending && <ArrowRight />}
          </Button>
        </div>
        {errors.topic && (
          <p role="alert" className="mt-2 text-[0.8125rem] text-bad">
            {errors.topic}
          </p>
        )}
        <div className="mt-3">
          <FormError message={errors.form} />
        </div>

        {suggestions.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[0.8125rem] text-ink-3">Suggested:</span>
            {suggestions.map((suggestion) => (
              <button
                key={`${suggestion.mode}-${suggestion.topic}`}
                type="button"
                onClick={() => {
                  setMode(suggestion.mode);
                  setTopic(suggestion.topic);
                }}
                className="max-w-full truncate rounded-full border border-line-strong px-3 py-1 text-[0.8125rem] text-ink-2 transition-colors hover:border-accent-line hover:bg-accent-soft hover:text-accent-ink"
              >
                {suggestion.label}
              </button>
            ))}
          </div>
        )}
      </form>
    </Card>
  );
}
