import type Anthropic from "@anthropic-ai/sdk";
import { eventFor, type TutorEvent } from "./tools";

type Block = { type: string; [key: string]: unknown };

/** The fields of a stored message this module needs. */
export type TranscriptRow = {
  id: number;
  role: "user" | "assistant";
  kind: "text" | "tool_results" | "context";
  content: unknown[];
  excluded: boolean;
};

// ── What the student sees ───────────────────────────────────────────────────

export type ChatPart = { type: "text"; text: string } | { type: "event"; event: TutorEvent };

export type ChatMessage = {
  /** Id of the first stored row behind this bubble. */
  id: number;
  role: "user" | "assistant";
  parts: ChatPart[];
  /** The tutor declined to respond to this message. */
  declined?: boolean;
};

const blocks = (row: TranscriptRow) => row.content as Block[];

/**
 * Collapses stored rows into chat bubbles: tool plumbing disappears, tool calls
 * that succeeded become small event chips, and the several assistant rows of
 * one turn merge into a single bubble.
 */
export function toChat(rows: TranscriptRow[]): ChatMessage[] {
  const failed = new Set<string>();
  for (const row of rows) {
    if (row.kind !== "tool_results") continue;
    for (const block of blocks(row)) {
      if (block.type === "tool_result" && block.is_error) failed.add(String(block.tool_use_id));
    }
  }

  const chat: ChatMessage[] = [];
  for (const row of rows) {
    if (row.kind !== "text") continue;
    const parts: ChatPart[] = [];
    for (const block of blocks(row)) {
      if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
        parts.push({ type: "text", text: block.text });
      } else if (block.type === "tool_use" && !failed.has(String(block.id))) {
        const event = eventFor(String(block.name), block.input);
        if (event) parts.push({ type: "event", event });
      }
    }
    if (!parts.length) continue;

    const previous = chat.at(-1);
    if (row.role === "assistant" && previous?.role === "assistant") {
      previous.parts.push(...parts);
    } else {
      chat.push({ id: row.id, role: row.role, parts, ...(row.excluded ? { declined: true } : {}) });
    }
  }
  return chat;
}

// ── What Claude sees ────────────────────────────────────────────────────────

/** Replays the conversation exactly as stored. Consecutive same-role turns are fine: the API merges them. */
export function toApiMessages(rows: TranscriptRow[]): Anthropic.Beta.BetaMessageParam[] {
  return rows
    .filter((row) => !row.excluded && row.content.length > 0)
    .map((row) => ({ role: row.role, content: row.content as Anthropic.Beta.BetaContentBlockParam[] }));
}

/** True when the conversation is waiting on the tutor. */
export function awaitingReply(rows: TranscriptRow[]): boolean {
  const last = rows.filter((row) => !row.excluded).at(-1);
  return last?.role === "user";
}

const DROPPED_BEFORE_FALLBACK = new Set(["thinking", "redacted_thinking", "tool_use", "server_tool_use"]);

/**
 * Prepares a response for storage. If another model took over part-way (a
 * `fallback` block), the declined model's reasoning and tool calls ahead of
 * that boundary can't be sent back, so they are dropped here, once, before
 * the turn is ever replayed. Everything else is kept byte-for-byte: Claude's
 * reasoning blocks are only valid in the conversation that produced them.
 */
export function forStorage(content: readonly object[]): unknown[] {
  const list = content as readonly Block[];
  const boundary = list.findLastIndex((block) => block.type === "fallback");
  if (boundary === -1) return [...list];
  return list.filter((block, index) => index >= boundary || !DROPPED_BEFORE_FALLBACK.has(block.type));
}

/** Tool calls in a stored response that the app must answer. */
export function toolCalls(content: unknown[]): { id: string; name: string; input: unknown }[] {
  return (content as Block[])
    .filter((block) => block.type === "tool_use")
    .map((block) => ({ id: String(block.id), name: String(block.name), input: block.input }));
}

export function hasVisibleText(content: unknown[]): boolean {
  return (content as Block[]).some((block) => block.type === "text" && typeof block.text === "string" && block.text.trim().length > 0);
}
