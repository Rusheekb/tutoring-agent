"use client";

import { ArrowLeft, ArrowUp, Check, ChevronDown, CircleAlert, Flag, ListChecks, NotebookPen, RotateCw, Target, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { endStudySession } from "@/actions/sessions";
import { TutorMark, tint } from "@/components/tutor-mark";
import { Button, LinkButton } from "@/components/ui/button";
import { Badge, Card, Spinner } from "@/components/ui/card";
import { SESSION_MODES, type SessionMode, type Strictness, type TutorColor, type TutorIcon } from "@/lib/catalog";
import type { SessionView } from "@/lib/tutor/engine";
import type { TutorEvent } from "@/lib/tutor/tools";
import type { ChatMessage, ChatPart } from "@/lib/tutor/transcript";
import { cn, percent } from "@/lib/utils";
import { Markdown } from "./markdown";
import { describePhase, ProgressPanel, ProgressSegments, type SessionNotes } from "./progress-panel";
import { useTutorSession } from "./use-tutor-session";

const MAX_LENGTH = 4000;

type Props = {
  sessionId: string;
  mode: SessionMode;
  topic: string;
  tutor: { id: string; name: string; subject: string; icon: TutorIcon; color: TutorColor; strictness: Strictness };
  initialMessages: ChatMessage[];
  initialView: SessionView;
  awaiting: boolean;
  /** False when replies are scripted (no API key configured). */
  live: boolean;
};

export function SessionRoom({ sessionId, mode, topic, tutor, initialMessages, initialView, awaiting, live: isLive }: Props) {
  const session = useTutorSession({ sessionId, initialMessages, initialView, awaiting });
  const { messages, view, live, problem, working } = session;
  const { progress } = view;
  const done = view.status === "completed";
  const home = `/app/tutors/${tutor.id}`;

  const studentTurns = messages.filter((message) => message.role === "user" && !message.declined).length;
  const notes = useMemo(() => collectNotes(messages, live), [messages, live]);
  const phase = describePhase(mode, progress, studentTurns);
  const [panelOpen, setPanelOpen] = useState(false);

  // Follow the conversation unless the student has scrolled up to re-read something.
  const follow = useRef(true);
  useEffect(() => {
    const onScroll = () => {
      follow.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useLayoutEffect(() => {
    if (follow.current) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [messages, live, done, problem]);

  const panel = <ProgressPanel mode={mode} progress={progress} studentTurns={studentTurns} tutorName={tutor.name} notes={notes} demo={!isLive} />;

  return (
    <div style={tint(tutor.color)} className="tint flex flex-1 flex-col">
      {/* Session bar */}
      <div className="sticky top-14 z-30 border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-5 sm:px-8">
          <Link
            href={home}
            aria-label={`Back to ${tutor.name}`}
            className="-ml-2 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <TutorMark icon={tutor.icon} color={tutor.color} size="sm" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[0.9375rem] leading-tight font-semibold">{topic}</h1>
            <p className="truncate text-[0.8125rem] leading-tight text-ink-3">
              {tutor.name} · {SESSION_MODES[mode].label}
            </p>
          </div>
          {done ? <Badge tone="good">Complete</Badge> : <EndSession sessionId={sessionId} disabled={working} />}
        </div>

        {/* Compact progress for small screens */}
        <div className="border-t border-line lg:hidden">
          <button
            type="button"
            onClick={() => setPanelOpen((open) => !open)}
            aria-expanded={panelOpen}
            className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 py-2.5 text-left sm:px-8"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem]">
                <span className="font-medium">{phase.title}</span>
                {phase.detail && <span className="text-ink-3"> · {phase.detail}</span>}
              </span>
              {mode === "mastery" && <ProgressSegments progress={progress} className="mt-1.5" />}
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition-transform", panelOpen && "rotate-180")} />
          </button>
          {panelOpen && <div className="scroll-quiet max-h-[60dvh] overflow-y-auto border-t border-line px-5 py-5 sm:px-8">{panel}</div>}
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
        {/* Conversation */}
        <div className="mx-auto flex w-full max-w-[44rem] min-w-0 flex-col">
          <div className="flex-1 space-y-7 pt-8 pb-6">
            <div role="log" aria-label="Conversation" className="space-y-7">
              {messages.map((message) => (
                <Message key={message.id} message={message} tutor={tutor} />
              ))}
            </div>
            {live && (
              <TutorRow tutor={tutor}>
                <Parts parts={live} tutorName={tutor.name} />
                <Thinking quiet={live.at(-1)?.type === "text"} />
              </TutorRow>
            )}
            {!live && working && (
              <TutorRow tutor={tutor}>
                <Thinking />
              </TutorRow>
            )}
            {problem && (
              <div role="alert" className="flex items-start gap-3 rounded-2xl border border-bad/25 bg-bad-soft px-4 py-3 text-sm text-bad">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <p className="flex-1 leading-relaxed">{problem.message}</p>
                {problem.retry && !working && (
                  <button
                    type="button"
                    onClick={() => void session.retry()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-medium hover:bg-bad/10"
                  >
                    <RotateCw className="size-3.5" /> Try again
                  </button>
                )}
              </div>
            )}
            {done && <Results mode={mode} topic={topic} view={view} tutor={tutor} />}
          </div>

          {!done && (
            <Composer
              disabled={working}
              exact={tutor.strictness === "exact" && mode !== "open"}
              placeholder={mode === "open" ? "Ask a question or share your working…" : "Type your answer…"}
              onSend={(text) => {
                follow.current = true;
                return session.send(text);
              }}
            />
          )}
        </div>

        {/* Progress */}
        <aside className="hidden lg:block">
          <div className="scroll-quiet sticky top-28 max-h-[calc(100dvh-7rem)] overflow-y-auto pt-8 pb-8">{panel}</div>
        </aside>
      </div>
    </div>
  );
}

/** Profile changes the tutor made during this session, newest facts winning. */
function collectNotes(messages: ChatMessage[], live: ChatPart[] | null): SessionNotes {
  const notes: SessionNotes = { struggles: [], strengths: [], resolved: [] };
  const add = (list: string[], items: string[]) => {
    for (const item of items) if (!list.includes(item)) list.push(item);
  };
  const parts = [...messages.flatMap((message) => message.parts), ...(live ?? [])];
  for (const part of parts) {
    if (part.type !== "event" || part.event.kind !== "profile") continue;
    add(notes.struggles, part.event.struggles);
    add(notes.strengths, part.event.strengths);
    add(notes.resolved, part.event.resolved);
  }
  notes.struggles = notes.struggles.filter((item) => !notes.resolved.includes(item));
  return notes;
}

// ── Messages ────────────────────────────────────────────────────────────────

function Message({ message, tutor }: { message: ChatMessage; tutor: Props["tutor"] }) {
  if (message.role === "assistant") {
    return (
      <TutorRow tutor={tutor}>
        <Parts parts={message.parts} tutorName={tutor.name} />
      </TutorRow>
    );
  }
  const text = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
  return (
    <div className="flex animate-fade flex-col items-end gap-1.5">
      <p
        className={cn(
          "max-w-[85%] rounded-[1.25rem] rounded-br-md border border-accent-line bg-accent-soft px-4 py-2.5 text-[0.9688rem] leading-relaxed break-words whitespace-pre-wrap",
          message.id < 0 && "opacity-70",
          message.declined && "border-line bg-sunken text-ink-3 line-through decoration-ink-3/40",
        )}
      >
        {text}
      </p>
      {message.declined && <p className="text-xs text-ink-3">Your tutor couldn&rsquo;t respond to this message, so it was left out of the session.</p>}
    </div>
  );
}

function TutorRow({ tutor, children }: { tutor: Props["tutor"]; children: React.ReactNode }) {
  return (
    <div className="flex animate-fade gap-3.5">
      <TutorMark icon={tutor.icon} color={tutor.color} size="sm" className="mt-0.5 hidden sm:inline-flex" />
      <div className="min-w-0 flex-1 space-y-3">{children}</div>
    </div>
  );
}

function Parts({ parts, tutorName }: { parts: ChatPart[]; tutorName: string }) {
  return (
    <>
      {parts.map((part, index) =>
        part.type === "text" ? <Markdown key={index} text={part.text} /> : <EventChips key={index} event={part.event} tutorName={tutorName} />,
      )}
    </>
  );
}

function Thinking({ quiet = false }: { quiet?: boolean }) {
  if (quiet) return null;
  return (
    <div role="status" aria-label="Your tutor is thinking" className="flex h-6 items-center gap-1.5">
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="size-1.5 animate-blink rounded-full bg-ink-3" style={{ animationDelay: `${dot * 0.18}s` }} />
      ))}
    </div>
  );
}

const chip = {
  accent: "border-accent-line bg-accent-soft text-accent-ink",
  good: "border-good/20 bg-good-soft text-good",
  bad: "border-bad/20 bg-bad-soft text-bad",
  neutral: "border-line bg-sunken text-ink-2",
};

function Chip({ tone, icon: Icon, children }: { tone: keyof typeof chip; icon: typeof Check; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.8125rem] font-medium", chip[tone])}>
      <Icon className="size-3.5 shrink-0" strokeWidth={2.25} />
      <span className="truncate">{children}</span>
    </span>
  );
}

function EventChips({ event, tutorName }: { event: TutorEvent; tutorName: string }) {
  switch (event.kind) {
    case "plan":
      return (
        <div>
          <Chip tone="accent" icon={ListChecks}>
            Your {event.steps.length}-step plan is set
          </Chip>
        </div>
      );
    case "answer":
      return (
        <div>
          {event.correct ? (
            <Chip tone="good" icon={Check}>
              Correct · {event.concept}
            </Chip>
          ) : (
            <Chip tone="bad" icon={X}>
              Not yet · {event.concept}
            </Chip>
          )}
        </div>
      );
    case "profile": {
      const rows = [
        ...event.struggles.map((text) => `${tutorName} noted a struggle: ${text}`),
        ...event.strengths.map((text) => `${tutorName} noted a strength: ${text}`),
        ...event.resolved.map((text) => `No longer a struggle: ${text}`),
      ];
      if (!rows.length) return null;
      return (
        <div className="flex flex-col items-start gap-1.5">
          {rows.map((row) => (
            <Chip key={row} tone="neutral" icon={NotebookPen}>
              {row}
            </Chip>
          ))}
        </div>
      );
    }
    case "complete":
      return (
        <div>
          <Chip tone="accent" icon={Flag}>
            Session complete
          </Chip>
        </div>
      );
  }
}

// ── Composer ────────────────────────────────────────────────────────────────

function Composer({
  disabled,
  exact,
  placeholder,
  onSend,
}: {
  disabled: boolean;
  exact: boolean;
  placeholder: string;
  onSend: (text: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const text = draft.trim();
  const canSend = !disabled && text.length > 0 && text.length <= MAX_LENGTH;

  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`;
  }, [draft]);

  // Hand the keyboard back as soon as the tutor has finished.
  useEffect(() => {
    if (!disabled && window.matchMedia("(pointer: fine)").matches) field.current?.focus({ preventScroll: true });
  }, [disabled]);

  async function submit() {
    if (!canSend) return;
    setDraft("");
    const accepted = await onSend(text);
    // If it never reached the tutor, give the words back rather than lose them.
    if (!accepted) setDraft((current) => current || text);
  }

  return (
    <div className="sticky bottom-0 z-20 -mx-2 bg-linear-to-t from-paper from-70% to-transparent px-2 pt-6 pb-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="flex items-end gap-2 rounded-[1.5rem] border border-line-strong bg-surface p-2 pl-4 shadow-lift transition-colors focus-within:border-accent"
      >
        <textarea
          ref={field}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void submit();
            }
          }}
          rows={1}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          aria-label="Your message"
          // Answers are graded as typed, so nothing may quietly rewrite them.
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="scroll-quiet max-h-[200px] min-h-10 flex-1 resize-none bg-transparent py-2 text-[0.9688rem] leading-relaxed outline-none placeholder:text-ink-3"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-contrast transition-[opacity,transform,filter] hover:brightness-110 active:scale-95 disabled:opacity-30"
        >
          {disabled ? <Spinner /> : <ArrowUp className="size-[1.125rem]" strokeWidth={2.25} />}
        </button>
      </form>
      <p className="mt-2 flex justify-between gap-4 px-4 text-xs text-ink-3">
        <span>{exact ? "Graded exactly as typed. Check brackets, signs and spelling." : "One question at a time."}</span>
        <span className="hidden shrink-0 sm:inline">
          {draft.length > MAX_LENGTH - 500 ? `${draft.length}/${MAX_LENGTH}` : "Enter to send · Shift + Enter for a new line"}
        </span>
      </p>
    </div>
  );
}

function EndSession({ sessionId, disabled }: { sessionId: string; disabled: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" disabled={disabled} onClick={() => setConfirming(true)}>
        <span>
          End<span className="hidden sm:inline"> session</span>
        </span>
      </Button>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Button variant="danger" size="sm" disabled={pending || disabled} onClick={() => startTransition(() => endStudySession(sessionId))}>
        {pending && <Spinner className="size-3" />} End now
      </Button>
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
        Keep going
      </Button>
    </span>
  );
}

// ── Results ─────────────────────────────────────────────────────────────────

function Results({ mode, topic, view, tutor }: { mode: SessionMode; topic: string; view: SessionView; tutor: Props["tutor"] }) {
  const { progress } = view;
  const home = `/app/tutors/${tutor.id}`;
  const startHref = (nextMode: SessionMode, nextTopic: string) => `${home}?mode=${nextMode}&topic=${encodeURIComponent(nextTopic)}`;
  const finalScore = progress.final.filter((item) => item.correct).length;
  const tested = mode === "mastery" && progress.final.length > 0;
  const accuracy = percent(progress.correct, progress.asked);
  const review = progress.reviewSteps.map((number) => ({ number, step: progress.plan[number - 1] })).filter((item) => item.step);
  const perfect = tested && finalScore === progress.final.length && review.length === 0;

  return (
    <Card className="animate-rise overflow-hidden">
      <div className="relative border-b border-line bg-accent-soft/50 px-6 py-7 sm:px-8">
        <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />
        <p className="eyebrow relative">Session complete</p>
        <div className="relative mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <h2 className="display text-[2rem] leading-[1.1] sm:text-[2.5rem]">
            {tested ? (perfect ? "You own this." : "Nearly there.") : progress.asked ? "Good work." : "Session closed."}
          </h2>
          {tested ? (
            <p className="font-mono text-[2rem] leading-none font-medium tabular-nums">
              {finalScore}
              <span className="text-ink-3">/{progress.final.length}</span>
              <span className="ml-2 font-sans text-sm font-normal text-ink-2">final test</span>
            </p>
          ) : (
            accuracy !== null && (
              <p className="font-mono text-[2rem] leading-none font-medium tabular-nums">
                {progress.correct}
                <span className="text-ink-3">/{progress.asked}</span>
                <span className="ml-2 font-sans text-sm font-normal text-ink-2">correct</span>
              </p>
            )
          )}
        </div>
      </div>

      <div className="space-y-6 px-6 py-6 sm:px-8">
        {progress.summary ? (
          <p className="text-[0.9688rem] leading-relaxed text-ink-2">{progress.summary}</p>
        ) : (
          <p className="text-[0.9688rem] leading-relaxed text-ink-2">
            You ended this session before the finish. Everything up to here is saved, and {tutor.name} will remember how it went.
          </p>
        )}

        {review.length > 0 && (
          <div>
            <p className="eyebrow">Review next</p>
            <ul className="mt-3 space-y-2">
              {review.map(({ number, step }) => (
                <li key={number}>
                  <Link
                    href={startHref("mastery", step.title)}
                    className="group flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition-colors hover:border-accent-line hover:bg-accent-soft/60"
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-bad-soft font-mono text-[0.6875rem] text-bad">{number}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{step.title}</span>
                    <span className="text-[0.8125rem] text-ink-3 group-hover:text-accent-ink">Master this</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          {mode === "mastery" && progress.plan.length > 0 ? (
            <LinkButton href={startHref("drill", topic)} variant="accent">
              <Target /> Drill this topic
            </LinkButton>
          ) : (
            <LinkButton href={startHref(mode, topic)} variant="accent">
              <RotateCw /> Go again
            </LinkButton>
          )}
          <LinkButton href={home} variant="secondary">
            Back to {tutor.name}
          </LinkButton>
        </div>
      </div>
    </Card>
  );
}
