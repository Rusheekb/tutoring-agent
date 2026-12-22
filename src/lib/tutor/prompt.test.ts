import { describe, expect, it } from "vitest";
import { EMPTY_PROFILE, initialProgress, type LearnerProfile } from "@/lib/catalog";
import { buildSystemPrompt, describeProfile, openingMessage, profileUpdateNote, type PromptTutor } from "./prompt";

const NOW = new Date("2026-03-01T15:00:00Z");
const profile: LearnerProfile = {
  currentGrade: "B-",
  targetGrade: "A",
  goal: "A 5 on the AP exam",
  struggles: [
    { id: "1", text: "Integration by parts", source: "you", addedAt: 1 },
    { id: "2", text: "Dropping negative signs", source: "tutor", addedAt: 2 },
  ],
  strengths: [{ id: "3", text: "u-substitution", source: "you", addedAt: 3 }],
  exams: [
    { id: "4", name: "Midterm 2", date: "2026-03-11" },
    { id: "5", name: "Old quiz", date: "2026-02-01" },
  ],
  scores: [{ id: "6", label: "Quiz 6", score: "62%", date: "2026-02-20" }],
  notes: "No calculators allowed.",
};
const tutor: PromptTutor = {
  name: "Newton",
  subject: "Calculus II",
  course: "MATH 1220",
  level: "College",
  style: "strict",
  strictness: "exact",
  instructions: "Use basketball analogies.",
  profile,
};
const build = (overrides: Partial<Parameters<typeof buildSystemPrompt>[0]> = {}) =>
  buildSystemPrompt({ studentName: "Ada", tutor, mode: "mastery", topic: "Integration by parts", past: [], now: NOW, ...overrides });

describe("describeProfile", () => {
  it("lists what the student shared and who noticed what", () => {
    const text = describeProfile(profile, NOW);
    expect(text).toContain("Current grade: B- · Target: A");
    expect(text).toContain("- Midterm 2: 2026-03-11 (in 10 days)");
    expect(text).not.toContain("Old quiz");
    expect(text).toContain("- Integration by parts\n");
    expect(text).toContain("- Dropping negative signs (you noticed this)");
    expect(text).toContain("- Quiz 6: 62% (Feb 20)");
    expect(text).toContain("No calculators allowed.");
  });

  it("says so when there is nothing to go on", () => {
    expect(describeProfile(EMPTY_PROFILE, NOW)).toMatch(/hasn't told you anything/);
  });
});

describe("buildSystemPrompt", () => {
  it("builds the mastery protocol around this tutor and student", () => {
    const prompt = build();
    expect(prompt).toContain("You are Newton, Ada's personal Calculus II tutor (MATH 1220, College)");
    for (const rule of ["exactly 3", "exactly 5 steps", "Not yet.", "Correct ✅", "Step X of 5 done", "FINAL TEST"]) {
      expect(prompt).toContain(rule);
    }
    expect(prompt).toContain("character by character");
    expect(prompt).toContain("Use basketball analogies.");
    expect(prompt).toContain("They want to master: Integration by parts");
    expect(prompt).toContain("If you're not sure something is true, say so.");
  });

  it("changes the grading rule with strictness", () => {
    const forgiving = build({ tutor: { ...tutor, strictness: "forgiving" } });
    expect(forgiving).not.toContain("character by character");
  });

  it("gives drill and open sessions their own protocols", () => {
    expect(build({ mode: "drill" })).toContain("They want to be drilled on: Integration by parts");
    expect(build({ mode: "drill" })).not.toContain("BUILD THE PLAN");
    expect(build({ mode: "open" })).toContain("They came in with: Integration by parts");
  });

  it("carries recent sessions forward", () => {
    const progress = {
      ...initialProgress("mastery"),
      plan: [1, 2, 3, 4, 5].map((n) => ({ title: `Step ${n}`, objective: "", status: "done" as const, attempts: 1 })),
      final: [true, true, false, true, true].map((correct, i) => ({ step: i + 1, correct })),
      reviewSteps: [3],
      summary: "Shaky on tabular method.",
    };
    const prompt = build({ past: [{ topic: "Tabular integration", mode: "mastery", completedAt: new Date("2026-02-25T10:00:00Z"), progress }] });
    expect(prompt).toContain('- "Tabular integration" (mastery, Feb 25) — final test 4/5 — needs review: Step 3 — Shaky on tabular method.');
    expect(build()).not.toContain("# Recent sessions with you");
  });

  it("is stable for the same inputs, so the cached prefix survives", () => {
    expect(build()).toBe(build());
  });
});

describe("conversation notes", () => {
  it("opens a session in the student's voice", () => {
    expect(openingMessage("mastery", "Limits")).toBe("What I want to learn: Limits");
    expect(openingMessage("drill", "Limits")).toBe("Drill me on: Limits");
    expect(openingMessage("open", "Why is 0! = 1?")).toBe("Why is 0! = 1?");
  });

  it("wraps a mid-session profile change as an app note", () => {
    const note = profileUpdateNote(profile, NOW);
    expect(note.startsWith("<app_note>")).toBe(true);
    expect(note).toContain("Current grade: B-");
  });
});
