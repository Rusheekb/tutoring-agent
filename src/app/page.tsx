import { ArrowRight, CalendarDays, Check, CircleCheck, Crosshair, ListChecks, MessageCircleQuestion, Route, Target, X, Zap } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { TutorMark, tint } from "@/components/tutor-mark";
import { Badge, Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { APP_NAME, SESSION_MODES, TEACHING_STYLES, type TeachingStyle, type TutorColor, type TutorIcon } from "@/lib/catalog";

async function AccountLinks() {
  const user = await getUser();
  if (user) {
    return (
      <LinkButton href="/app" size="sm">
        Open app <ArrowRight />
      </LinkButton>
    );
  }
  return <GuestLinks />;
}

function GuestLinks() {
  return (
    <>
      <LinkButton href="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">
        Sign in
      </LinkButton>
      <LinkButton href="/signup" size="sm">
        Get started
      </LinkButton>
    </>
  );
}

export default function LandingPage() {
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      <div aria-hidden className="dot-grid pointer-events-none absolute inset-x-0 top-0 h-[44rem]" />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-ink-2 md:flex">
          <a href="#method" className="transition-colors hover:text-ink">
            The method
          </a>
          <a href="#memory" className="transition-colors hover:text-ink">
            Personalisation
          </a>
          <a href="#tutors" className="transition-colors hover:text-ink">
            Tutors
          </a>
        </nav>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <Suspense fallback={<GuestLinks />}>
            <AccountLinks />
          </Suspense>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pt-14 pb-10 text-center sm:px-8 sm:pt-20">
          <p className="animate-rise mx-auto inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1 pr-3.5 pl-1.5 text-[0.8125rem] text-ink-2 shadow-card backdrop-blur">
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-ink">New</span>
            A personal tutor for every class you take
          </p>
          <h1 className="display animate-rise mx-auto mt-7 max-w-4xl text-[2.9rem] [animation-delay:60ms] sm:text-7xl md:text-[5.25rem]">
            A tutor that won&rsquo;t let you move on until you <em className="text-accent">actually</em> know it.
          </h1>
          <p className="animate-rise mx-auto mt-6 max-w-2xl text-[1.0625rem] leading-relaxed text-ink-2 [animation-delay:120ms] sm:text-lg">
            {APP_NAME} builds an AI tutor for each of your subjects. It knows your grades, your weak spots and your exam
            dates, and it teaches by testing you, one step at a time, until every answer is exactly right.
          </p>
          <div className="animate-rise mt-9 flex flex-wrap items-center justify-center gap-3 [animation-delay:180ms]">
            <LinkButton href="/signup" size="lg">
              Build your first tutor <ArrowRight />
            </LinkButton>
            <LinkButton href="#method" variant="secondary" size="lg">
              See how it works
            </LinkButton>
          </div>
          <p className="animate-rise mt-4 text-[0.8125rem] text-ink-3 [animation-delay:220ms]">Free to start. Two minutes to your first session.</p>
        </section>

        {/* Product preview */}
        <section className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">
          <div className="animate-rise [animation-delay:280ms]">
            <SessionPreview />
          </div>
        </section>

        {/* Method */}
        <section id="method" className="border-y border-line bg-surface/60">
          <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
            <div className="max-w-2xl">
              <p className="eyebrow">The method</p>
              <h2 className="display mt-3 text-4xl sm:text-5xl">Explaining is easy. Knowing is the point.</h2>
              <p className="mt-4 text-[1.0625rem] leading-relaxed text-ink-2">
                Most AI tutors hand you a tidy explanation and move on. Yours runs every session through the same four
                moves, and the last one is not negotiable.
              </p>
            </div>
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {METHOD.map((step, index) => (
                <li key={step.title}>
                  <Card className="h-full p-6">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                        <step.icon className="size-5" strokeWidth={1.75} />
                      </span>
                      <span className="font-mono text-xs text-ink-3">0{index + 1}</span>
                    </div>
                    <h3 className="mt-5 text-[1.0625rem] font-semibold">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-2">{step.body}</p>
                  </Card>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Personalisation */}
        <section id="memory" className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="eyebrow">Personalisation</p>
            <h2 className="display mt-3 text-4xl sm:text-5xl">Tell it where you stand. It takes it from there.</h2>
            <p className="mt-4 text-[1.0625rem] leading-relaxed text-ink-2">
              Give each tutor your current grade, your target, what keeps tripping you up and when the exam is. Every
              question, example and plan is aimed at the gap between where you are and where you need to be.
            </p>
            <ul className="mt-8 space-y-4">
              {MEMORY.map((item) => (
                <li key={item.title} className="flex gap-3.5">
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-good-soft text-good">
                    <Check className="size-3.5" strokeWidth={2.5} />
                  </span>
                  <p className="text-[0.9375rem] leading-relaxed text-ink-2">
                    <span className="font-medium text-ink">{item.title}</span> {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <ProfilePreview />
        </section>

        {/* Tutors */}
        <section id="tutors" className="border-t border-line bg-surface/60">
          <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow">Your tutors</p>
              <h2 className="display mt-3 text-4xl sm:text-5xl">One for every class. Each with its own temper.</h2>
              <p className="mt-4 text-[1.0625rem] leading-relaxed text-ink-2">
                Name them, pick a look, choose how they teach and how strictly they grade. A drill sergeant for organic
                chemistry, a patient mentor for essays.
              </p>
            </div>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {SAMPLE_TUTORS.map((tutor) => (
                <Card key={tutor.name} style={tint(tutor.color)} className="tint p-6">
                  <div className="flex items-start justify-between">
                    <TutorMark icon={tutor.icon} color={tutor.color} size="lg" />
                    <Badge tone="accent">{TEACHING_STYLES[tutor.style].label}</Badge>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{tutor.name}</h3>
                  <p className="text-sm text-ink-2">{tutor.course}</p>
                  <div className="mt-5 flex items-center gap-2 text-sm">
                    <span className="font-mono text-ink-2">{tutor.from}</span>
                    <ArrowRight className="size-3.5 text-ink-3" />
                    <span className="font-mono font-medium text-accent-ink">{tutor.to}</span>
                    <span className="ml-auto inline-flex items-center gap-1.5 text-[0.8125rem] text-ink-3">
                      <CalendarDays className="size-3.5" /> {tutor.exam}
                    </span>
                  </div>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-sunken">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${tutor.progress}%` }} />
                  </div>
                </Card>
              ))}
            </div>

            <div className="mt-16 grid gap-4 md:grid-cols-3">
              {MODES.map((mode) => (
                <div key={mode.key} className="rounded-2xl border border-dashed border-line-strong p-6">
                  <mode.icon className="size-5 text-accent" strokeWidth={1.75} />
                  <h3 className="mt-4 font-semibold">
                    {SESSION_MODES[mode.key].label} <span className="font-normal text-ink-3">· {SESSION_MODES[mode.key].tagline}</span>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{SESSION_MODES[mode.key].blurb}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
          <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-16 text-center text-paper sm:px-16 sm:py-20">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-accent opacity-25 blur-3xl"
            />
            <h2 className="display relative mx-auto max-w-2xl text-4xl sm:text-6xl">Stop rereading. Start knowing.</h2>
            <p className="relative mx-auto mt-5 max-w-lg text-[1.0625rem] leading-relaxed text-paper/70">
              Build a tutor for the class that worries you most and run one mastery session tonight.
            </p>
            <Link
              href="/signup"
              className="relative mt-9 inline-flex h-12 items-center gap-2 rounded-full bg-paper px-6 text-[0.9375rem] font-medium text-ink transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              Build your first tutor <ArrowRight className="size-[1.125rem]" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-[0.8125rem] text-ink-3 sm:flex-row sm:px-8">
          <Logo />
          <p>Tutors are AI. They can be wrong, and they&rsquo;ll tell you when they&rsquo;re unsure.</p>
        </div>
      </footer>
    </div>
  );
}

const METHOD = [
  {
    icon: Crosshair,
    title: "Find out what you know",
    body: "Three short questions before any teaching, so the session starts where you actually are.",
  },
  {
    icon: Route,
    title: "Build your plan",
    body: "Exactly five steps from your current level to your goal, laid out before you begin.",
  },
  {
    icon: ListChecks,
    title: "Teach one step",
    body: "A short explanation and one concrete example. Never the next step until this one sticks.",
  },
  {
    icon: Target,
    title: "Test, then test again",
    body: "One question with one exact answer. Miss it and you hear “Not yet”, a new angle, a new question.",
  },
];

const MEMORY = [
  { title: "Grades and goals.", body: "A B- aiming for an A gets a different session than a D trying to pass." },
  { title: "Struggles and strengths.", body: "Weak spots get targeted. Strengths become the examples." },
  { title: "Exam dates.", body: "With nine days left, your tutor prioritises what will be on the paper." },
  { title: "It learns as you go.", body: "Miss the same idea twice and your tutor notes it for next time, without being asked." },
];

const SAMPLE_TUTORS: {
  name: string;
  course: string;
  icon: TutorIcon;
  color: TutorColor;
  style: TeachingStyle;
  from: string;
  to: string;
  exam: string;
  progress: number;
}[] = [
  { name: "Euler", course: "AP Calculus BC", icon: "sigma", color: "ultramarine", style: "strict", from: "B-", to: "A", exam: "Final in 9 days", progress: 68 },
  { name: "Marie", course: "Organic Chemistry II", icon: "flask", color: "moss", style: "sprint", from: "71%", to: "85%", exam: "Midterm in 3 weeks", progress: 41 },
  { name: "Clio", course: "Modern European History", icon: "landmark", color: "amber", style: "mentor", from: "B+", to: "A-", exam: "Essay due Friday", progress: 83 },
];

const MODES = [
  { key: "mastery", icon: Target },
  { key: "drill", icon: Zap },
  { key: "open", icon: MessageCircleQuestion },
] as const;

function SessionPreview() {
  return (
    <Card className="overflow-hidden rounded-[1.75rem] shadow-float">
      <div className="flex items-center gap-3 border-b border-line bg-sunken/50 px-5 py-3">
        <div className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
        </div>
        <div className="mx-auto flex items-center gap-2 text-[0.8125rem] text-ink-3">
          <TutorMark icon="sigma" color="ultramarine" size="sm" className="size-5 rounded-md [&_svg]:size-3" />
          Euler · Integration by parts
        </div>
        <span className="w-10" aria-hidden />
      </div>
      <div className="grid text-left lg:grid-cols-[1fr_19rem]">
        <div className="space-y-5 p-5 sm:p-8">
          <PreviewTutor>
            <p>
              <strong>Step 2 of 5: Choosing u.</strong> Pick the factor that gets <em>simpler</em> when you differentiate it. In{" "}
              <code>∫ x·eˣ dx</code>, that&rsquo;s <code>x</code>: its derivative is just 1.
            </p>
            <p>
              Your turn. In <code>∫ x·cos(x) dx</code>, what is <code>dv</code>?
            </p>
          </PreviewTutor>
          <PreviewStudent>cos(x)</PreviewStudent>
          <PreviewTutor>
            <div className="mb-2">
              <Badge tone="bad">
                <X /> Not yet
              </Badge>
            </div>
            <p>
              <strong>Not yet.</strong> Think of <code>dv</code> as a complete little piece of the integral: it always carries
              its differential with it. If <code>u = x</code>, everything left over is <code>dv</code>.
            </p>
            <p>
              New one. In <code>∫ x·sin(x) dx</code>, what is <code>dv</code>?
            </p>
          </PreviewTutor>
          <PreviewStudent>sin(x) dx</PreviewStudent>
          <PreviewTutor>
            <div className="mb-2">
              <Badge tone="good">
                <Check /> Correct
              </Badge>
            </div>
            <p>
              <strong>Correct ✅</strong> Step 2 of 5 done.
            </p>
          </PreviewTutor>
        </div>
        <aside className="border-t border-line bg-sunken/40 p-6 lg:border-t-0 lg:border-l">
          <p className="eyebrow">Your plan</p>
          <ol className="mt-4 space-y-3.5">
            {["The product rule, reversed", "Choosing u", "Applying the formula", "Repeated parts", "Definite integrals"].map((title, index) => (
              <li key={title} className="flex items-center gap-3 text-sm">
                {index < 2 ? (
                  <CircleCheck className="size-[1.125rem] shrink-0 text-good" />
                ) : index === 2 ? (
                  <span className="inline-flex size-[1.125rem] shrink-0 items-center justify-center rounded-full border-2 border-accent">
                    <span className="size-1.5 rounded-full bg-accent" />
                  </span>
                ) : (
                  <span className="size-[1.125rem] shrink-0 rounded-full border-2 border-line-strong" />
                )}
                <span className={index < 2 ? "text-ink-3 line-through decoration-line-strong" : index === 2 ? "font-medium" : "text-ink-2"}>
                  {title}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-7 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <p className="font-mono text-xl">83%</p>
              <p className="mt-0.5 text-xs text-ink-3">Accuracy</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <p className="font-mono text-xl">4</p>
              <p className="mt-0.5 text-xs text-ink-3">In a row</p>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-accent-line bg-accent-soft p-3.5 text-[0.8125rem] leading-snug text-accent-ink">
            <span className="font-medium">Euler noted:</span> drops the dx when naming dv.
          </div>
        </aside>
      </div>
    </Card>
  );
}

function PreviewTutor({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <TutorMark icon="sigma" color="ultramarine" size="sm" className="mt-0.5" />
      <div className="prose-tutor max-w-xl min-w-0">{children}</div>
    </div>
  );
}

function PreviewStudent({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <div className="rounded-2xl rounded-br-md bg-ink px-4 py-2.5 font-mono text-sm text-paper">{children}</div>
    </div>
  );
}

function ProfilePreview() {
  return (
    <Card className="p-6 shadow-lift sm:p-8">
      <div className="flex items-center gap-3.5">
        <TutorMark icon="sigma" color="ultramarine" />
        <div>
          <p className="font-semibold">What Euler knows about you</p>
          <p className="text-[0.8125rem] text-ink-3">AP Calculus BC</p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          ["Now", "B-"],
          ["Target", "A"],
          ["Final exam", "9 days"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-sunken p-3.5">
            <p className="text-xs text-ink-3">{label}</p>
            <p className="mt-1 font-mono text-lg">{value}</p>
          </div>
        ))}
      </div>
      <p className="eyebrow mt-7">Struggling with</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Badge tone="bad">Series convergence tests</Badge>
        <Badge tone="bad">Trig substitution</Badge>
        <Badge tone="accent">Drops the dx when naming dv · noted by Euler</Badge>
      </div>
      <p className="eyebrow mt-6">Doing well with</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Badge tone="good">Derivative rules</Badge>
        <Badge tone="good">u-substitution</Badge>
      </div>
      <p className="eyebrow mt-6">Recent results</p>
      <ul className="mt-2.5 divide-y divide-line text-sm">
        {[
          ["Unit 6 quiz", "62%"],
          ["Midterm 2", "78%"],
        ].map(([label, score]) => (
          <li key={label} className="flex justify-between py-2">
            <span className="text-ink-2">{label}</span>
            <span className="font-mono">{score}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
