"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SessionView, TurnEvent } from "@/lib/tutor/engine";
import type { ChatMessage, ChatPart } from "@/lib/tutor/transcript";

type StreamEvent = TurnEvent | { t: "sent"; message: ChatMessage };

export type Problem = {
  message: string;
  /** Whether asking for the reply again makes sense. */
  retry: boolean;
};

/** How often to check back while another request is still writing the reply. */
const RECHECK_MS = 3000;
const MAX_RECHECKS = 60;

/**
 * Drives one study session from the browser: sends messages, reads the tutor's
 * streamed turn, and keeps the transcript and progress in step with it.
 */
export function useTutorSession({
  sessionId,
  initialMessages,
  initialView,
  awaiting,
}: {
  sessionId: string;
  initialMessages: ChatMessage[];
  initialView: SessionView;
  awaiting: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [view, setView] = useState(initialView);
  /** The reply being written right now, or null when the tutor is idle. */
  const [live, setLive] = useState<ChatPart[] | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Another tab or an earlier request is still generating; we check back. */
  const [rechecks, setRechecks] = useState(0);
  const [recheckAt, setRecheckAt] = useState<number | null>(null);
  const busy = useRef(false);

  const run = useCallback(
    async (text?: string): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setProblem(null);
      setRecheckAt(null);
      setLive([]);

      const pendingId = -Date.now();
      if (text) setMessages((list) => [...list, { id: pendingId, role: "user", parts: [{ type: "text", text }] }]);
      const dropPending = () => setMessages((list) => list.filter((message) => message.id !== pendingId));

      let parts: ChatPart[] = [];
      let roundStart = 0;
      let settled = false;
      let accepted = false;

      const handle = (event: StreamEvent) => {
        switch (event.t) {
          case "sent":
            setMessages((list) => list.map((message) => (message.id === pendingId ? event.message : message)));
            break;
          case "delta": {
            const last = parts.at(-1);
            parts =
              last?.type === "text"
                ? [...parts.slice(0, -1), { type: "text", text: last.text + event.text }]
                : [...parts, { type: "text", text: event.text }];
            setLive(parts);
            break;
          }
          case "reset":
            // The model call restarted: discard what it had written this round.
            parts = parts.slice(0, roundStart);
            setLive(parts);
            break;
          case "event":
            parts = [...parts, { type: "event", event: event.event }];
            setLive(parts);
            break;
          case "state":
            roundStart = parts.length;
            setView(event.state);
            break;
          case "done":
            settled = true;
            setMessages((list) => [...list, ...event.reply]);
            break;
          case "error":
            settled = true;
            setMessages((list) => {
              const next = [...list, ...event.reply];
              if (event.code !== "declined") return next;
              const index = next.findLastIndex((message) => message.role === "user");
              return next.map((message, i) => (i === index ? { ...message, declined: true } : message));
            });
            setProblem({ message: event.message, retry: event.code !== "declined" });
            break;
        }
      };

      try {
        const response = await fetch(`/api/sessions/${sessionId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(text ? { text } : {}),
        });

        if (!response.ok || !response.body) {
          const info = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
          dropPending();
          if (response.status === 401) {
            router.push("/login");
          } else if (response.status === 409 && info?.code === "busy") {
            // Someone else holds the turn (another tab, or a request we lost). Check back shortly.
            if (text) setProblem({ message: "Your tutor is still replying. Give it a moment, then send again.", retry: false });
            setRecheckAt(Date.now() + RECHECK_MS);
          } else if (response.status === 409) {
            // Our copy of the session is stale: reload it.
            router.refresh();
          } else {
            setProblem({ message: info?.error ?? "Something went wrong. Try again.", retry: !text && response.status !== 429 });
          }
          return false;
        }

        accepted = true;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline: number;
          while ((newline = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            if (line) handle(JSON.parse(line) as StreamEvent);
          }
        }
        if (!settled) throw new Error("stream ended early");
        return true;
      } catch {
        if (!accepted) {
          dropPending();
          setProblem({ message: "Couldn't reach the server. Check your connection and try again.", retry: !text });
          return false;
        }
        // The message was stored and the server keeps writing even if we lost it, so check back for the reply.
        if (!settled) {
          setProblem({ message: "The connection dropped. Picking the reply back up…", retry: false });
          setRecheckAt(Date.now() + RECHECK_MS);
        }
        return true;
      } finally {
        busy.current = false;
        setLive(null);
      }
    },
    [router, sessionId],
  );

  // Ask for the reply the conversation is waiting on: on arrival, and again while another request holds the turn.
  const due = recheckAt ?? (awaiting && initialView.status === "active" ? 0 : null);
  const kicked = useRef(false);
  useEffect(() => {
    if (due === null) return;
    if (due === 0 && kicked.current) return;
    const timer = setTimeout(
      () => {
        if (due === 0) kicked.current = true;
        else if (rechecks >= MAX_RECHECKS) {
          setRecheckAt(null);
          setProblem({ message: "Your tutor is taking too long. Reload the page to try again.", retry: false });
          return;
        } else setRechecks((count) => count + 1);
        void run();
      },
      Math.max(0, due - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [due, rechecks, run]);

  return {
    messages,
    view,
    live,
    problem,
    /** True from the moment a message is sent until the tutor has finished (or we're waiting on another request). */
    working: live !== null || recheckAt !== null,
    send: (text: string) => run(text),
    retry: () => run(),
    dismiss: () => setProblem(null),
  };
}
