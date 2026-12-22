import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import {
  FINAL_TEST_LENGTH,
  PLAN_LENGTH,
  PROFILE_LIMITS,
  type LearnerProfile,
  type ProfileItem,
  type SessionMode,
  type SessionProgress,
} from "@/lib/catalog";
import { itemKey } from "@/lib/validation";

/**
 * The tutor keeps score through tools. Each call is validated, applied to the
 * session by a pure reducer, and answered with a short instruction for what
 * to do next, so progress lives in the database rather than in the model's
 * recollection of the conversation.
 */

// ── Definitions sent to Claude ──────────────────────────────────────────────

const SET_STUDY_PLAN: Anthropic.Beta.BetaTool = {
  name: "set_study_plan",
  description:
    "Save the 5-step study plan. Call this exactly once per mastery session, right after the student has answered the third diagnostic question and before you show them the plan. The app displays the plan and tracks progress against it.",
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    properties: {
      steps: {
        type: "array",
        description: `Exactly ${PLAN_LENGTH} steps, in teaching order, from where the student is now to their goal.`,
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short name of the step, under 8 words." },
            objective: {
              type: "string",
              description: "One sentence: what the student will be able to do after this step.",
            },
          },
          required: ["title", "objective"],
        },
      },
    },
    required: ["steps"],
  },
};

const RECORD_ANSWER: Anthropic.Beta.BetaTool = {
  name: "record_answer",
  description:
    "Record your grading of the student's answer to a test question. Call this every time the student answers a step check, a final-test question or a drill question, before you write your reply. Do not call it for diagnostic answers, for questions the student asks you, or when they ask to skip. The result tells you where the session stands and what to do next.",
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    properties: {
      correct: { type: "boolean", description: "Whether the answer is correct under this tutor's grading standard." },
      concept: {
        type: "string",
        description: "The specific idea the question tested, in a few words (e.g. 'chain rule with trig').",
      },
      step: {
        type: "integer",
        description: "Final test only: the plan step (1-5) this question covered.",
      },
    },
    required: ["correct", "concept"],
  },
};

const UPDATE_LEARNER_PROFILE: Anthropic.Beta.BetaTool = {
  name: "update_learner_profile",
  description:
    "Update what you remember about this student across sessions. Call it when you see clear evidence: add a struggle after they miss the same idea twice or reveal a real misconception; add a strength when they answer something hard correctly first try; mark a struggle resolved when they now handle it reliably. Keep entries specific and short ('sign errors when distributing negatives', not 'algebra'). Don't call it for one-off slips.",
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    properties: {
      add_struggles: { type: "array", items: { type: "string" }, description: "New specific weak spots." },
      add_strengths: { type: "array", items: { type: "string" }, description: "New specific strengths." },
      resolved_struggles: {
        type: "array",
        items: { type: "string" },
        description: "Existing struggles, quoted as they appear in the profile, that the student has now overcome.",
      },
    },
  },
};

const COMPLETE_SESSION: Anthropic.Beta.BetaTool = {
  name: "complete_session",
  description:
    "Close the session. In a mastery session, call this once, immediately after the fifth final-test answer is recorded. In a drill or open session, call it when the student says they are done. After this the session is read-only.",
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    properties: {
      summary: {
        type: "string",
        description: "One or two sentences on what the student can now do and what is still shaky. Written to the student.",
      },
      review_steps: {
        type: "array",
        items: { type: "integer" },
        description: "Mastery only: plan steps (1-5) the student should review.",
      },
      strengths: { type: "array", items: { type: "string" }, description: "Specific strengths shown in this session." },
      struggles: { type: "array", items: { type: "string" }, description: "Specific weak spots that remain." },
    },
    required: ["summary"],
  },
};

export function toolsFor(mode: SessionMode): Anthropic.Beta.BetaTool[] {
  if (mode === "mastery") return [SET_STUDY_PLAN, RECORD_ANSWER, UPDATE_LEARNER_PROFILE, COMPLETE_SESSION];
  if (mode === "drill") return [RECORD_ANSWER, UPDATE_LEARNER_PROFILE, COMPLETE_SESSION];
  return [UPDATE_LEARNER_PROFILE, COMPLETE_SESSION];
}

// ── Input validation (Claude streams tool inputs unvalidated) ───────────────

const short = (max: number) => z.string().trim().min(1).max(max);
const topics = z.array(z.string().trim().max(200)).max(8).optional();

const inputs = {
  set_study_plan: z.object({
    steps: z.array(z.object({ title: short(120), objective: short(400) })).length(PLAN_LENGTH),
  }),
  record_answer: z.object({
    correct: z.boolean(),
    concept: short(160),
    step: z.number().int().min(1).max(PLAN_LENGTH).optional(),
  }),
  update_learner_profile: z.object({
    add_struggles: topics,
    add_strengths: topics,
    resolved_struggles: topics,
  }),
  complete_session: z.object({
    summary: short(800),
    review_steps: z.array(z.number().int().min(1).max(PLAN_LENGTH)).max(PLAN_LENGTH).optional(),
    strengths: topics,
    struggles: topics,
  }),
} as const;

type ToolName = keyof typeof inputs;
const isToolName = (name: string): name is ToolName => name in inputs;

// ── What the student sees when a tool runs ──────────────────────────────────

export type TutorEvent =
  | { kind: "plan"; steps: { title: string; objective: string }[] }
  | { kind: "answer"; correct: boolean; concept: string }
  | { kind: "profile"; struggles: string[]; strengths: string[]; resolved: string[] }
  | { kind: "complete"; summary: string };

const clean = (list: string[] | undefined) => (list ?? []).map((text) => text.trim()).filter(Boolean);

/** The UI event for a tool call, or null if the input is malformed. */
export function eventFor(name: string, rawInput: unknown): TutorEvent | null {
  if (!isToolName(name)) return null;
  const parsed = inputs[name].safeParse(rawInput);
  if (!parsed.success) return null;
  switch (name) {
    case "set_study_plan":
      return { kind: "plan", steps: (parsed.data as z.infer<typeof inputs.set_study_plan>).steps };
    case "record_answer": {
      const data = parsed.data as z.infer<typeof inputs.record_answer>;
      return { kind: "answer", correct: data.correct, concept: data.concept };
    }
    case "update_learner_profile": {
      const data = parsed.data as z.infer<typeof inputs.update_learner_profile>;
      const event = {
        kind: "profile" as const,
        struggles: clean(data.add_struggles),
        strengths: clean(data.add_strengths),
        resolved: clean(data.resolved_struggles),
      };
      return event.struggles.length + event.strengths.length + event.resolved.length > 0 ? event : null;
    }
    case "complete_session":
      return { kind: "complete", summary: (parsed.data as z.infer<typeof inputs.complete_session>).summary };
  }
}

// ── The reducer ─────────────────────────────────────────────────────────────

export type ToolState = {
  mode: SessionMode;
  status: "active" | "completed";
  progress: SessionProgress;
  profile: LearnerProfile;
};

export type ToolOutcome = {
  state: ToolState;
  /** Returned to Claude as the tool result. */
  result: string;
  isError: boolean;
};

const fail = (state: ToolState, result: string): ToolOutcome => ({ state, result, isError: true });
const ok = (state: ToolState, result: string): ToolOutcome => ({ state, result, isError: false });

function remember(
  list: ProfileItem[],
  additions: string[],
  now: number,
  makeId: () => string,
): ProfileItem[] {
  const next = [...list];
  const known = new Set(next.map((item) => itemKey(item.text)));
  for (const raw of additions) {
    const text = raw.slice(0, PROFILE_LIMITS.itemLength);
    const key = itemKey(text);
    if (!key || known.has(key)) continue;
    if (next.length >= PROFILE_LIMITS.items) {
      // Full: make room by forgetting the tutor's own oldest note, never the student's.
      const oldest = next.findIndex((item) => item.source === "tutor");
      if (oldest === -1) break;
      next.splice(oldest, 1);
    }
    next.push({ id: makeId(), text, source: "tutor", addedAt: now });
    known.add(key);
  }
  return next;
}

function applyProfile(
  profile: LearnerProfile,
  change: { struggles?: string[]; strengths?: string[]; resolved?: string[] },
  now: number,
  makeId: () => string,
): LearnerProfile {
  const resolved = new Set(clean(change.resolved).map(itemKey));
  const struggles = profile.struggles.filter((item) => !resolved.has(itemKey(item.text)));
  return {
    ...profile,
    struggles: remember(struggles, clean(change.struggles), now, makeId),
    strengths: remember(profile.strengths, clean(change.strengths), now, makeId),
  };
}

function grade(progress: SessionProgress, correct: boolean, concept: string): SessionProgress {
  const streak = correct ? progress.streak + 1 : 0;
  const missed = correct || progress.missed.includes(concept) ? progress.missed : [...progress.missed, concept].slice(-12);
  return {
    ...progress,
    asked: progress.asked + 1,
    correct: progress.correct + (correct ? 1 : 0),
    streak,
    bestStreak: Math.max(progress.bestStreak, streak),
    missed,
  };
}

export function applyTool(
  state: ToolState,
  name: string,
  rawInput: unknown,
  now: number,
  makeId: () => string,
): ToolOutcome {
  if (!isToolName(name) || !toolsFor(state.mode).some((tool) => tool.name === name)) {
    return fail(state, `Unknown tool "${name}".`);
  }
  if (state.status === "completed") {
    return fail(state, "This session is already complete. Nothing more can be recorded.");
  }
  const parsed = inputs[name].safeParse(rawInput);
  if (!parsed.success) {
    // Echo the unusable input back so Claude can correct and retry.
    return fail(state, JSON.stringify({ INVALID_JSON: JSON.stringify(rawInput ?? null), problem: z.prettifyError(parsed.error) }));
  }
  const { progress } = state;

  switch (name) {
    case "set_study_plan": {
      const { steps } = parsed.data as z.infer<typeof inputs.set_study_plan>;
      if (progress.phase !== "diagnostic") {
        const current = progress.plan.findIndex((step) => step.status === "current") + 1;
        return fail(state, `A plan is already saved and can't be replaced. Continue with ${current ? `step ${current}` : "the final test"}.`);
      }
      const plan = steps.map((step, index) => ({
        ...step,
        status: index === 0 ? ("current" as const) : ("pending" as const),
        attempts: 0,
      }));
      return ok(
        { ...state, progress: { ...progress, phase: "learning", plan } },
        `Plan saved. Show the student the numbered ${PLAN_LENGTH}-step plan, then teach step 1 ("${steps[0].title}") and end with its test question.`,
      );
    }

    case "record_answer": {
      const { correct, concept, step } = parsed.data as z.infer<typeof inputs.record_answer>;

      if (progress.phase === "diagnostic") {
        return fail(state, "Diagnostic answers aren't graded. Ask all 3 diagnostic questions, then call set_study_plan.");
      }

      if (progress.phase === "practice") {
        const next = grade(progress, correct, concept);
        return ok(
          { ...state, progress: next },
          `Recorded: ${correct ? "correct" : "incorrect"}. Score so far ${next.correct}/${next.asked}, current streak ${next.streak}.`,
        );
      }

      if (progress.phase === "learning") {
        const index = progress.plan.findIndex((item) => item.status === "current");
        const number = index + 1;
        const plan = progress.plan.map((item, i) => (i === index ? { ...item, attempts: item.attempts + 1 } : item));
        const graded = grade({ ...progress, plan }, correct, concept);
        if (!correct) {
          return ok(
            { ...state, progress: graded },
            `Recorded: incorrect (attempt ${plan[index].attempts} on step ${number}). Start your reply with "Not yet." Explain the same idea in a different way than before, don't reveal the answer, then ask a NEW question on the same idea and wait.`,
          );
        }
        const advanced = plan.map((item, i) =>
          i === index ? { ...item, status: "done" as const } : i === index + 1 ? { ...item, status: "current" as const } : item,
        );
        if (number < PLAN_LENGTH) {
          return ok(
            { ...state, progress: { ...graded, plan: advanced } },
            `Recorded: correct. Step ${number} of ${PLAN_LENGTH} is done. Say "Correct ✅" and "Step ${number} of ${PLAN_LENGTH} done", then teach step ${number + 1} ("${advanced[index + 1].title}") and end with its test question.`,
          );
        }
        return ok(
          { ...state, progress: { ...graded, plan: advanced, phase: "final" } },
          `Recorded: correct. All ${PLAN_LENGTH} steps are done. Say "Correct ✅" and "Step ${PLAN_LENGTH} of ${PLAN_LENGTH} done", then start the final test: ${FINAL_TEST_LENGTH} questions, one per step, one at a time. Ask final question 1 (on step 1, "${advanced[0].title}") now and wait.`,
        );
      }

      // Final test: every question is asked once; a miss is noted, not retried.
      if (progress.final.length >= FINAL_TEST_LENGTH) {
        return fail(state, "The final test is already fully recorded. Call complete_session.");
      }
      const final = [...progress.final, { step: step ?? progress.final.length + 1, correct }];
      const graded = { ...grade(progress, correct, concept), final };
      const verdict = correct ? "correct" : "incorrect";
      if (final.length < FINAL_TEST_LENGTH) {
        const upcoming = final.length + 1;
        return ok(
          { ...state, progress: graded },
          `Recorded final question ${final.length} of ${FINAL_TEST_LENGTH}: ${verdict}. Say "${correct ? "Correct ✅" : "Not yet."}" without revealing the answer or re-asking, then ask final question ${upcoming} (on step ${upcoming}, "${progress.plan[upcoming - 1]?.title ?? ""}") and wait.`,
        );
      }
      const score = final.filter((item) => item.correct).length;
      const missedSteps = [...new Set(final.filter((item) => !item.correct).map((item) => item.step))];
      return ok(
        { ...state, progress: graded },
        `Recorded final question ${FINAL_TEST_LENGTH} of ${FINAL_TEST_LENGTH}: ${verdict}. Final score ${score}/${FINAL_TEST_LENGTH}. ${
          missedSteps.length ? `Missed steps: ${missedSteps.join(", ")}.` : "Nothing missed."
        } Now call complete_session with a short summary, review_steps, and any strengths or struggles you observed.`,
      );
    }

    case "update_learner_profile": {
      const data = parsed.data as z.infer<typeof inputs.update_learner_profile>;
      const profile = applyProfile(
        state.profile,
        { struggles: data.add_struggles, strengths: data.add_strengths, resolved: data.resolved_struggles },
        now,
        makeId,
      );
      return ok({ ...state, profile }, "Profile updated. Carry on with the session; don't mention this to the student.");
    }

    case "complete_session": {
      const data = parsed.data as z.infer<typeof inputs.complete_session>;
      if (state.mode === "mastery" && (progress.phase !== "final" || progress.final.length < FINAL_TEST_LENGTH)) {
        const where =
          progress.phase === "diagnostic"
            ? "the diagnostic isn't finished"
            : progress.phase === "learning"
              ? `step ${progress.plan.findIndex((item) => item.status === "current") + 1} isn't passed yet`
              : `only ${progress.final.length} of ${FINAL_TEST_LENGTH} final-test answers are recorded`;
        return fail(state, `Not yet: ${where}. A mastery session can only be completed after the full final test.`);
      }
      const missedSteps = progress.final.filter((item) => !item.correct).flatMap((item) => (item.step ? [item.step] : []));
      const reviewSteps = [...new Set([...(data.review_steps ?? []), ...missedSteps])].sort((a, b) => a - b);
      const profile = applyProfile(state.profile, { struggles: data.struggles, strengths: data.strengths }, now, makeId);
      const score = progress.final.filter((item) => item.correct).length;
      return ok(
        {
          ...state,
          status: "completed",
          profile,
          progress: { ...progress, phase: "done", summary: data.summary, reviewSteps },
        },
        state.mode === "mastery"
          ? `Session complete. Tell the student their final score (${score}/${FINAL_TEST_LENGTH}), ${
              reviewSteps.length ? `to review step${reviewSteps.length > 1 ? "s" : ""} ${reviewSteps.join(", ")}` : "that nothing needs review"
            }, and one sentence on what to do next. Keep it short.`
          : "Session complete. Give the student a two-sentence wrap-up: how they did and what to work on next.",
      );
    }
  }
}
