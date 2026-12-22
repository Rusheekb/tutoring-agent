import { describe, expect, it } from "vitest";
import { EMPTY_PROFILE, FINAL_TEST_LENGTH, initialProgress, PLAN_LENGTH, PROFILE_LIMITS, type SessionMode } from "@/lib/catalog";
import { applyTool, eventFor, toolsFor, type ToolState } from "./tools";

const NOW = 1_800_000_000_000;
let counter = 0;
const makeId = () => `id${counter++}`;

const start = (mode: SessionMode): ToolState => ({ mode, status: "active", progress: initialProgress(mode), profile: EMPTY_PROFILE });
const plan = { steps: Array.from({ length: PLAN_LENGTH }, (_, i) => ({ title: `Step ${i + 1}`, objective: `Do thing ${i + 1}` })) };

/** Applies a tool and insists it succeeded. */
function run(state: ToolState, name: string, input: unknown): ToolState {
  const outcome = applyTool(state, name, input, NOW, makeId);
  expect(outcome.isError, outcome.result).toBe(false);
  return outcome.state;
}
const refused = (state: ToolState, name: string, input: unknown) => {
  const outcome = applyTool(state, name, input, NOW, makeId);
  expect(outcome.isError).toBe(true);
  expect(outcome.state).toBe(state);
  return outcome.result;
};
const answer = (correct: boolean, concept = "idea", step?: number) => ({ correct, concept, ...(step ? { step } : {}) });

describe("mastery session", () => {
  it("offers each mode only its own tools", () => {
    expect(toolsFor("mastery").map((tool) => tool.name)).toEqual(["set_study_plan", "record_answer", "update_learner_profile", "complete_session"]);
    expect(toolsFor("drill").map((tool) => tool.name)).toEqual(["record_answer", "update_learner_profile", "complete_session"]);
    expect(toolsFor("open").map((tool) => tool.name)).toEqual(["update_learner_profile", "complete_session"]);
    expect(refused(start("open"), "record_answer", answer(true))).toMatch(/Unknown tool/);
  });

  it("does not grade diagnostic answers", () => {
    expect(refused(start("mastery"), "record_answer", answer(true))).toMatch(/Diagnostic answers aren't graded/);
  });

  it("requires a plan of exactly five steps, once", () => {
    expect(refused(start("mastery"), "set_study_plan", { steps: plan.steps.slice(0, 4) })).toContain("INVALID_JSON");
    const state = run(start("mastery"), "set_study_plan", plan);
    expect(state.progress.phase).toBe("learning");
    expect(state.progress.plan.map((step) => step.status)).toEqual(["current", "pending", "pending", "pending", "pending"]);
    expect(refused(state, "set_study_plan", plan)).toMatch(/can't be replaced/);
  });

  it("holds the student on a step until they get it right", () => {
    let state = run(start("mastery"), "set_study_plan", plan);
    state = run(state, "record_answer", answer(false, "chain rule"));
    state = run(state, "record_answer", answer(false, "chain rule"));
    expect(state.progress.plan[0]).toMatchObject({ status: "current", attempts: 2 });
    expect(state.progress.plan[1].status).toBe("pending");
    expect(state.progress.missed).toEqual(["chain rule"]);
    expect(state.progress).toMatchObject({ asked: 2, correct: 0, streak: 0 });

    state = run(state, "record_answer", answer(true, "chain rule"));
    expect(state.progress.plan[0]).toMatchObject({ status: "done", attempts: 3 });
    expect(state.progress.plan[1].status).toBe("current");
    expect(state.progress).toMatchObject({ asked: 3, correct: 1, streak: 1, phase: "learning" });
  });

  it("cannot be completed before the final test is finished", () => {
    let state = start("mastery");
    expect(refused(state, "complete_session", { summary: "done" })).toMatch(/diagnostic isn't finished/);
    state = run(state, "set_study_plan", plan);
    expect(refused(state, "complete_session", { summary: "done" })).toMatch(/step 1 isn't passed yet/);
    for (let i = 0; i < PLAN_LENGTH; i++) state = run(state, "record_answer", answer(true));
    expect(state.progress.phase).toBe("final");
    state = run(state, "record_answer", answer(true, "idea", 1));
    expect(refused(state, "complete_session", { summary: "done" })).toMatch(/only 1 of 5/);
  });

  it("runs the whole protocol and reports which steps to review", () => {
    let state = run(start("mastery"), "set_study_plan", plan);
    for (let i = 0; i < PLAN_LENGTH; i++) state = run(state, "record_answer", answer(true));
    expect(state.progress.plan.every((step) => step.status === "done")).toBe(true);

    const finals = [true, false, true, false, true];
    finals.forEach((correct, i) => {
      state = run(state, "record_answer", answer(correct, `final ${i + 1}`, i + 1));
    });
    expect(state.progress.final).toHaveLength(FINAL_TEST_LENGTH);
    // A missed final question is not asked again, and a sixth can't be recorded.
    expect(refused(state, "record_answer", answer(true, "extra", 2))).toMatch(/already fully recorded/);

    state = run(state, "complete_session", { summary: "Solid on most of it.", review_steps: [4], struggles: ["step two idea"] });
    expect(state.status).toBe("completed");
    expect(state.progress).toMatchObject({ phase: "done", summary: "Solid on most of it.", reviewSteps: [2, 4], bestStreak: 6 });
    expect(state.profile.struggles.map((item) => [item.text, item.source])).toEqual([["step two idea", "tutor"]]);
    expect(refused(state, "record_answer", answer(true))).toMatch(/already complete/);
  });
});

describe("drill session", () => {
  it("keeps score and a streak, and can end at any time", () => {
    let state = start("drill");
    for (const correct of [true, true, false, true]) state = run(state, "record_answer", answer(correct, correct ? "a" : "b"));
    expect(state.progress).toMatchObject({ asked: 4, correct: 3, streak: 1, bestStreak: 2, missed: ["b"] });
    state = run(state, "complete_session", { summary: "3 of 4." });
    expect(state.status).toBe("completed");
  });
});

describe("learner profile", () => {
  it("adds tutor notes without duplicating what is already known", () => {
    const profile = { ...EMPTY_PROFILE, struggles: [{ id: "a", text: "Sign errors", source: "you" as const, addedAt: 1 }] };
    let state: ToolState = { ...start("open"), profile };
    state = run(state, "update_learner_profile", { add_struggles: ["  sign   ERRORS ", "Limits at infinity"], add_strengths: ["Factoring"] });
    expect(state.profile.struggles.map((item) => item.text)).toEqual(["Sign errors", "Limits at infinity"]);
    expect(state.profile.struggles[1]).toMatchObject({ source: "tutor", addedAt: NOW });
    expect(state.profile.strengths.map((item) => item.text)).toEqual(["Factoring"]);
  });

  it("removes a struggle the student has overcome", () => {
    const profile = { ...EMPTY_PROFILE, struggles: [{ id: "a", text: "Sign errors", source: "you" as const, addedAt: 1 }] };
    const state = run({ ...start("open"), profile }, "update_learner_profile", { resolved_struggles: ["sign errors"] });
    expect(state.profile.struggles).toEqual([]);
  });

  it("never pushes out the student's own notes when the list is full", () => {
    const mine = Array.from({ length: PROFILE_LIMITS.items }, (_, i) => ({ id: `m${i}`, text: `Mine ${i}`, source: "you" as const, addedAt: i }));
    const full = run({ ...start("open"), profile: { ...EMPTY_PROFILE, struggles: mine } }, "update_learner_profile", { add_struggles: ["New one"] });
    expect(full.profile.struggles).toEqual(mine);

    const mixed = [{ id: "t", text: "Tutor's old note", source: "tutor" as const, addedAt: 0 }, ...mine.slice(1)];
    const swapped = run({ ...start("open"), profile: { ...EMPTY_PROFILE, struggles: mixed } }, "update_learner_profile", { add_struggles: ["New one"] });
    expect(swapped.profile.struggles).toHaveLength(PROFILE_LIMITS.items);
    expect(swapped.profile.struggles.map((item) => item.text)).not.toContain("Tutor's old note");
    expect(swapped.profile.struggles.at(-1)?.text).toBe("New one");
  });
});

describe("eventFor", () => {
  it("describes valid tool calls and ignores malformed ones", () => {
    expect(eventFor("record_answer", { correct: false, concept: "u-sub" })).toEqual({ kind: "answer", correct: false, concept: "u-sub" });
    expect(eventFor("set_study_plan", plan)).toMatchObject({ kind: "plan" });
    expect(eventFor("record_answer", { correct: "yes" })).toBeNull();
    expect(eventFor("launch_rocket", {})).toBeNull();
  });
});
