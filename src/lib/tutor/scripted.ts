import { FINAL_TEST_LENGTH, PLAN_LENGTH } from "@/lib/catalog";
import { newId } from "@/lib/ids";
import type { ModelReply, ModelRequest, TutorModel } from "./model";

/**
 * Demo mode. With no ANTHROPIC_API_KEY the app still has to be explorable, so
 * this stands in for Claude with scripted replies that walk the real session
 * machinery (diagnostic, plan, steps, final test) through the same tools.
 * It teaches nothing and says so.
 */

const PASS = "next";
const say = (text: string): ModelReply => ({ content: [{ type: "text", text }], stop: "end" });
const call = (name: string, input: object): ModelReply => ({
  content: [{ type: "tool_use", id: `toolu_demo_${newId(12)}`, name, input }],
  stop: "tools",
});

const HOW_TO = `*Demo mode: type* \`${PASS}\` *to simulate a correct answer, or anything else to simulate a miss.*`;
const wantsOut = (text: string) => /^(done|stop|quit|end|finish)\b/i.test(text.trim());
const passed = (text: string) => text.trim().toLowerCase() === PASS;

function mastery({ demo }: ModelRequest): ModelReply {
  const { state, topic, studentTurns, lastStudentText, toolResults } = demo;
  const { progress } = state;
  const current = progress.plan.findIndex((step) => step.status === "current");

  if (toolResults) {
    const result = toolResults.at(-1)?.content ?? "";
    if (state.status === "completed") {
      const score = progress.final.filter((item) => item.correct).length;
      const review = progress.reviewSteps.length ? `Review step ${progress.reviewSteps.join(", ")}.` : "Nothing to review.";
      return say(`Final score: **${score}/${FINAL_TEST_LENGTH}**. ${review}\n\nThat's the whole flow. Add an \`ANTHROPIC_API_KEY\` and this becomes a real tutor.`);
    }
    if (result.startsWith("Plan saved")) {
      const list = progress.plan.map((step, index) => `${index + 1}. **${step.title}**`).join("\n");
      return say(`Here's your plan:\n\n${list}\n\n**Step 1: ${progress.plan[0].title}.** A real tutor would teach this step here with one concrete example, then test you.\n\n${HOW_TO}`);
    }
    if (progress.phase === "final") {
      const asked = progress.final.length;
      if (asked >= FINAL_TEST_LENGTH) {
        return call("complete_session", {
          summary: `You worked through all ${PLAN_LENGTH} demo steps on ${topic}.`,
          strengths: [],
          struggles: [],
        });
      }
      const verdict = asked === 0 ? `Correct ✅ Step ${PLAN_LENGTH} of ${PLAN_LENGTH} done.` : progress.final[asked - 1].correct ? "Correct ✅" : "Not yet.";
      return say(`${verdict}\n\n**Final test, question ${asked + 1} of ${FINAL_TEST_LENGTH}** (on step ${asked + 1}: ${progress.plan[asked]?.title}).\n\n${HOW_TO}`);
    }
    if (result.startsWith("Recorded: correct")) {
      return say(`Correct ✅ Step ${current} of ${PLAN_LENGTH} done.\n\n**Step ${current + 1}: ${progress.plan[current].title}.** A real tutor would teach this step here, then test you.\n\n${HOW_TO}`);
    }
    return say(`Not yet. A real tutor would now explain **${progress.plan[current]?.title}** a different way, then ask a new question on the same idea.\n\n${HOW_TO}`);
  }

  if (progress.phase === "diagnostic") {
    const answered = studentTurns - 1;
    if (answered >= 3) {
      return call("set_study_plan", {
        steps: ["Core vocabulary", "The key idea", "A worked example", "Common traps", "Exam-style problems"].map((title) => ({
          title,
          objective: `Placeholder objective for "${title}" in ${topic}.`,
        })),
      });
    }
    const intro = answered === 0 ? `You're in **demo mode**, so these replies are scripted. A real tutor would ask three questions about *${topic}* to find out what you already know.\n\n` : "";
    return say(`${intro}**Diagnostic question ${answered + 1} of 3.** Type anything to continue.`);
  }

  if (progress.phase === "learning" || progress.phase === "final") {
    const title = progress.phase === "final" ? progress.plan[progress.final.length]?.title : progress.plan[current]?.title;
    return call("record_answer", { correct: passed(lastStudentText), concept: title ?? topic });
  }
  return say("This session is complete.");
}

function drill({ demo }: ModelRequest): ModelReply {
  const { state, topic, studentTurns, lastStudentText, toolResults } = demo;
  const { progress } = state;

  if (toolResults) {
    if (state.status === "completed") return say(`Wrapped up: **${progress.correct}/${progress.asked}** correct. Add an \`ANTHROPIC_API_KEY\` to drill for real.`);
    const last = toolResults.at(-1)?.content ?? "";
    const verdict = last.startsWith("Recorded: correct") ? "Correct ✅" : "Not yet.";
    return say(`${verdict} Score ${progress.correct}/${progress.asked}.\n\n**Question ${progress.asked + 1}.** ${HOW_TO} Type \`done\` to finish.`);
  }
  if (studentTurns <= 1) {
    return say(`You're in **demo mode**, so these replies are scripted. A real tutor would fire exam-style questions on *${topic}* one at a time.\n\n**Question 1.** ${HOW_TO} Type \`done\` to finish.`);
  }
  if (wantsOut(lastStudentText)) {
    return call("complete_session", { summary: `Demo drill on ${topic}: ${progress.correct} of ${progress.asked} correct.` });
  }
  return call("record_answer", { correct: passed(lastStudentText), concept: topic });
}

function open({ demo }: ModelRequest): ModelReply {
  const { state, studentTurns, lastStudentText, toolResults } = demo;
  if (toolResults) return say(state.status === "completed" ? "Session closed. Add an `ANTHROPIC_API_KEY` to ask real questions." : "Noted.");
  if (studentTurns > 1 && wantsOut(lastStudentText)) return call("complete_session", { summary: "Demo Q&A session." });
  return say("You're in **demo mode**, so this reply is scripted. A real tutor would answer your question briefly, give one concrete example, then check that it landed.\n\nType `done` to close the session.");
}

export const scriptedModel: TutorModel = {
  live: false,
  async reply(request) {
    const { mode } = request.demo.state;
    const reply = mode === "mastery" ? mastery(request) : mode === "drill" ? drill(request) : open(request);
    // Trickle the text out so the interface streams the way it does with Claude.
    for (const block of reply.content as { type: string; text?: string }[]) {
      if (block.type !== "text" || !block.text) continue;
      for (const piece of block.text.match(/\S+\s*/g) ?? []) {
        request.onText(piece);
        await new Promise((resolve) => setTimeout(resolve, 14));
      }
    }
    return reply;
  },
};
