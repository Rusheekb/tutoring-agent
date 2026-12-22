import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ToolState } from "./tools";
import { scriptedModel } from "./scripted";

/** One model response, already in the block format that gets stored and replayed. */
export type ModelReply = {
  content: object[];
  /**
   * end: the tutor finished speaking. tools: it called tools and expects results.
   * declined: a safety classifier stopped the response. truncated: cut off mid tool call.
   */
  stop: "end" | "tools" | "declined" | "truncated";
};

export type ModelRequest = {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  tools: Anthropic.Beta.BetaTool[];
  onText: (delta: string) => void;
  /** Discard text streamed so far: the attempt is being re-issued. */
  onReset: () => void;
  /** Only read by the scripted demo model. */
  demo: {
    topic: string;
    state: ToolState;
    studentTurns: number;
    lastStudentText: string;
    toolResults: { content: string; isError: boolean }[] | null;
  };
};

export interface TutorModel {
  /** False for the scripted demo model. */
  readonly live: boolean;
  reply(request: ModelRequest): Promise<ModelReply>;
}

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
type Effort = (typeof EFFORTS)[number];

export function modelSettings() {
  const effort = process.env.TUTOR_EFFORT?.trim() as Effort | undefined;
  return {
    // An API key, a bearer token, or a named `ant auth login` profile: any of the credentials the SDK resolves by itself.
    hasKey: Boolean(
      process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim() || process.env.ANTHROPIC_PROFILE?.trim(),
    ),
    model: process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-6",
    effort: effort && EFFORTS.includes(effort) ? effort : ("medium" as Effort),
  };
}

/** Whether replies come from Claude (true) or the scripted demo (false). */
export function isLive(): boolean {
  return modelSettings().hasKey;
}

let client: Anthropic | undefined;

const claude: TutorModel = {
  live: true,
  async reply({ system, messages, tools, onText, onReset }) {
    client ??= new Anthropic();
    const { model, effort } = modelSettings();

    for (let attempt = 0; ; attempt++) {
      const stream = client.beta.messages.stream({
        model,
        // Thinking counts toward this ceiling, so it is deliberately roomy.
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01", "thinking-binding-controls-2026-08-01"],
        // If a safety classifier declines (it can misfire on e.g. biology or
        // security coursework), retry once on the model Anthropic recommends.
        fallbacks: "default",
        thinking: {
          type: "adaptive",
          // Sessions freeze their system prompt, but a deploy can still change
          // the tool definitions under a conversation in flight. Drop the
          // reasoning that no longer matches rather than fail the request.
          block_binding: { prefix_mismatch_behavior: "drop_block" },
        },
        output_config: { effort },
        cache_control: { type: "ephemeral" },
        system,
        tools,
        messages,
      });
      stream.on("text", onText);

      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await stream.finalMessage();
      } catch (error) {
        // API errors (auth, rate limit, bad request) are the caller's to handle.
        // Anything else is a dropped connection or a tool input that could not
        // be parsed at all; both are worth one more try.
        if (error instanceof Anthropic.APIError || attempt >= 2) throw error;
        onReset();
        continue;
      }

      const calledTools = message.content.some((block) => block.type === "tool_use");
      if (message.stop_reason === "refusal") return { content: message.content, stop: "declined" };
      if (message.stop_reason === "tool_use") return { content: message.content, stop: "tools" };
      // Any other stop with a tool call in it means the call may be cut off; never run it.
      if (calledTools && message.stop_reason !== "end_turn") return { content: message.content, stop: "truncated" };
      return { content: message.content, stop: "end" };
    }
  },
};

export function tutorModel(): TutorModel {
  return isLive() ? claude : scriptedModel;
}

/** A message that is safe to show a student, for any failure while generating. */
export function explainFailure(error: unknown): { code: "config" | "busy" | "failed"; message: string } {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return { code: "config", message: "The tutor couldn't sign in to Claude. Check the ANTHROPIC_API_KEY on the server." };
  }
  if (error instanceof Anthropic.RateLimitError) {
    return { code: "busy", message: "Your tutor is getting a lot of questions right now. Give it a few seconds and try again." };
  }
  if (error instanceof Anthropic.NotFoundError) {
    return { code: "config", message: "The configured Claude model wasn't found. Check ANTHROPIC_MODEL on the server." };
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return { code: "busy", message: "Couldn't reach Claude. Check your connection and try again." };
  }
  if (error instanceof Anthropic.APIError && typeof error.status === "number" && error.status >= 500) {
    return { code: "busy", message: "Claude is briefly unavailable. Try again in a moment." };
  }
  return { code: "failed", message: "Something went wrong while your tutor was replying. Try again." };
}
