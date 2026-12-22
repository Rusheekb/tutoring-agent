/**
 * Everything a student can pick when shaping a tutor, plus the shapes of the
 * data a tutor remembers. Shared by server and client.
 */

export const APP_NAME = "Lyceum";

// ── Tutor look ──────────────────────────────────────────────────────────────

/** Accent colours are stored by key; hue/chroma feed the CSS in globals.css. */
export const TUTOR_COLORS = {
  ultramarine: { label: "Ultramarine", hue: 265, chroma: 0.19 },
  violet: { label: "Violet", hue: 300, chroma: 0.18 },
  rose: { label: "Rose", hue: 10, chroma: 0.18 },
  amber: { label: "Amber", hue: 65, chroma: 0.15 },
  moss: { label: "Moss", hue: 135, chroma: 0.13 },
  teal: { label: "Teal", hue: 190, chroma: 0.11 },
  sky: { label: "Sky", hue: 235, chroma: 0.15 },
  graphite: { label: "Graphite", hue: 260, chroma: 0.02 },
} as const;
export type TutorColor = keyof typeof TUTOR_COLORS;
export const TUTOR_COLOR_KEYS = Object.keys(TUTOR_COLORS) as [TutorColor, ...TutorColor[]];

export const TUTOR_ICONS = [
  "sigma",
  "calculator",
  "atom",
  "flask",
  "dna",
  "code",
  "book",
  "feather",
  "languages",
  "globe",
  "landmark",
  "scale",
  "chart",
  "brain",
  "music",
  "palette",
] as const;
export type TutorIcon = (typeof TUTOR_ICONS)[number];

// ── Teaching style ──────────────────────────────────────────────────────────

export const TEACHING_STYLES = {
  strict: {
    label: "Strict coach",
    blurb: "Direct, no filler. High standards, nothing less than exactly right.",
  },
  socratic: {
    label: "Socratic guide",
    blurb: "Leads you to each idea with questions instead of telling you.",
  },
  mentor: {
    label: "Patient mentor",
    blurb: "Warm and encouraging, with the bar just as high.",
  },
  sprint: {
    label: "Exam sprinter",
    blurb: "Fast and exam-focused: likely questions, traps, shortcuts.",
  },
} as const;
export type TeachingStyle = keyof typeof TEACHING_STYLES;
export const TEACHING_STYLE_KEYS = Object.keys(TEACHING_STYLES) as [TeachingStyle, ...TeachingStyle[]];

export const STRICTNESS = {
  exact: {
    label: "Exact",
    blurb: "Character by character. One typo and it's wrong.",
  },
  standard: {
    label: "Standard",
    blurb: "Must be fully right; spacing and capitalisation don't count.",
  },
  forgiving: {
    label: "Forgiving",
    blurb: "Graded on understanding. Typos and informal notation are fine.",
  },
} as const;
export type Strictness = keyof typeof STRICTNESS;
export const STRICTNESS_KEYS = Object.keys(STRICTNESS) as [Strictness, ...Strictness[]];

export const LEVELS = [
  "Middle school",
  "High school",
  "AP / IB",
  "Undergraduate",
  "Graduate",
  "Professional / self-study",
] as const;
export type Level = (typeof LEVELS)[number];

// ── Session modes ───────────────────────────────────────────────────────────

export const SESSION_MODES = {
  mastery: {
    label: "Mastery",
    tagline: "Learn it properly",
    blurb: "3 diagnostic questions, a 5-step plan, a test after every step, then a final exam.",
    prompt: "What do you want to master?",
    placeholder: "e.g. Integration by parts",
  },
  drill: {
    label: "Drill",
    tagline: "Practice under pressure",
    blurb: "Rapid exam-style questions, one at a time, graded on the spot.",
    prompt: "What should we drill?",
    placeholder: "e.g. Chapter 4 vocabulary",
  },
  open: {
    label: "Ask",
    tagline: "Get unstuck",
    blurb: "Bring a question or a problem. Your tutor explains, then checks you got it.",
    prompt: "What are you stuck on?",
    placeholder: "e.g. Why does the limit definition of e work?",
  },
} as const;
export type SessionMode = keyof typeof SESSION_MODES;
export const SESSION_MODE_KEYS = Object.keys(SESSION_MODES) as [SessionMode, ...SessionMode[]];

// ── What a tutor remembers about its student ────────────────────────────────

export type ProfileItem = {
  id: string;
  text: string;
  /** Who added it: the student, or the tutor after watching them work. */
  source: "you" | "tutor";
  addedAt: number;
};

export type ProfileExam = { id: string; name: string; date: string };
export type ProfileScore = { id: string; label: string; score: string; date: string };

export type LearnerProfile = {
  currentGrade: string;
  targetGrade: string;
  goal: string;
  struggles: ProfileItem[];
  strengths: ProfileItem[];
  exams: ProfileExam[];
  scores: ProfileScore[];
  notes: string;
};

export const EMPTY_PROFILE: LearnerProfile = {
  currentGrade: "",
  targetGrade: "",
  goal: "",
  struggles: [],
  strengths: [],
  exams: [],
  scores: [],
  notes: "",
};

export const PROFILE_LIMITS = {
  items: 16,
  itemLength: 120,
  exams: 8,
  scores: 12,
  notes: 2000,
} as const;

// ── Live state of a study session ───────────────────────────────────────────

export type PlanStep = {
  title: string;
  objective: string;
  status: "pending" | "current" | "done";
  /** Attempts at this step's check question so far. */
  attempts: number;
};

export type SessionPhase = "diagnostic" | "learning" | "final" | "practice" | "done";

export type SessionProgress = {
  phase: SessionPhase;
  plan: PlanStep[];
  /** Graded answers across the whole session. */
  asked: number;
  correct: number;
  streak: number;
  bestStreak: number;
  /** Final-test results: one entry per question, in order. */
  final: { step: number | null; correct: boolean }[];
  /** Concepts missed at least once, most recent last. */
  missed: string[];
  summary: string;
  reviewSteps: number[];
};

export const FINAL_TEST_LENGTH = 5;
export const PLAN_LENGTH = 5;

export function initialProgress(mode: SessionMode): SessionProgress {
  return {
    phase: mode === "mastery" ? "diagnostic" : "practice",
    plan: [],
    asked: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    final: [],
    missed: [],
    summary: "",
    reviewSteps: [],
  };
}
