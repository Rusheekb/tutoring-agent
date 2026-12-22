import { describe, expect, it } from "vitest";
import { awaitingReply, forStorage, hasVisibleText, toApiMessages, toChat, toolCalls, type TranscriptRow } from "./transcript";

let nextId = 1;
const row = (role: TranscriptRow["role"], kind: TranscriptRow["kind"], content: unknown[], excluded = false): TranscriptRow => ({
  id: nextId++,
  role,
  kind,
  content,
  excluded,
});
const text = (value: string) => ({ type: "text", text: value });
const call = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input });
const result = (id: string, isError = false) => ({ type: "tool_result", tool_use_id: id, content: "ok", ...(isError ? { is_error: true } : {}) });

describe("toChat", () => {
  it("merges the rows of one tutor turn into a single bubble and hides the plumbing", () => {
    const rows = [
      row("user", "text", [text("What I want to learn: limits")]),
      row("assistant", "text", [{ type: "thinking", thinking: "", signature: "sig" }, call("t1", "record_answer", { correct: true, concept: "limits" })]),
      row("user", "tool_results", [result("t1")]),
      row("user", "context", [text("<app_note>profile changed</app_note>")]),
      row("assistant", "text", [text("Correct ✅")]),
    ];
    const chat = toChat(rows);
    expect(chat).toHaveLength(2);
    expect(chat[0]).toMatchObject({ role: "user", parts: [{ type: "text", text: "What I want to learn: limits" }] });
    expect(chat[1].role).toBe("assistant");
    expect(chat[1].parts).toEqual([
      { type: "event", event: { kind: "answer", correct: true, concept: "limits" } },
      { type: "text", text: "Correct ✅" },
    ]);
  });

  it("shows no chip for a tool call that was rejected", () => {
    const rows = [
      row("assistant", "text", [call("t1", "complete_session", { summary: "done" })]),
      row("user", "tool_results", [result("t1", true)]),
      row("assistant", "text", [text("Let's keep going.")]),
    ];
    expect(toChat(rows)[0].parts).toEqual([{ type: "text", text: "Let's keep going." }]);
  });

  it("marks a message the tutor declined", () => {
    const chat = toChat([row("user", "text", [text("hello")], true)]);
    expect(chat[0].declined).toBe(true);
  });
});

describe("toApiMessages", () => {
  it("replays stored rows unchanged, minus excluded and empty ones", () => {
    const thinking = { type: "thinking", thinking: "", signature: "sig" };
    const rows = [
      row("user", "text", [text("one")]),
      row("user", "text", [text("declined")], true),
      row("assistant", "text", []),
      row("assistant", "text", [thinking, text("two")]),
    ];
    const messages = toApiMessages(rows);
    expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(messages[1].content).toBe(rows[3].content);
  });
});

describe("awaitingReply", () => {
  it("is true when the student, or a tool result, spoke last", () => {
    expect(awaitingReply([row("user", "text", [text("hi")])])).toBe(true);
    expect(awaitingReply([row("assistant", "text", [call("t", "x", {})]), row("user", "tool_results", [result("t")])])).toBe(true);
    expect(awaitingReply([row("user", "text", [text("hi")]), row("assistant", "text", [text("hello")])])).toBe(false);
  });

  it("ignores a declined message", () => {
    expect(awaitingReply([row("assistant", "text", [text("hello")]), row("user", "text", [text("bad")], true)])).toBe(false);
  });
});

describe("forStorage", () => {
  it("keeps an ordinary response exactly as it arrived", () => {
    const content = [{ type: "thinking", thinking: "", signature: "s" }, text("hi"), call("t", "record_answer", {})];
    expect(forStorage(content)).toEqual(content);
  });

  it("drops the declined model's reasoning and tool calls ahead of a fallback", () => {
    const content = [
      { type: "thinking", thinking: "", signature: "old" },
      text("partial"),
      call("t0", "record_answer", {}),
      { type: "fallback", from: "a", to: "b" },
      { type: "thinking", thinking: "", signature: "new" },
      call("t1", "record_answer", {}),
      text("final"),
    ];
    expect(forStorage(content).map((block) => (block as { type: string }).type)).toEqual(["text", "fallback", "thinking", "tool_use", "text"]);
    expect(toolCalls(forStorage(content)).map((item) => item.id)).toEqual(["t1"]);
  });
});

describe("hasVisibleText", () => {
  it("needs real text, not whitespace or tool calls", () => {
    expect(hasVisibleText([text("  \n")])).toBe(false);
    expect(hasVisibleText([call("t", "x", {})])).toBe(false);
    expect(hasVisibleText([text("Not yet.")])).toBe(true);
  });
});
