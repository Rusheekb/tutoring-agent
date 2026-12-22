"use client";

import { ArrowRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteStudySession } from "@/actions/sessions";
import { Badge, Spinner } from "@/components/ui/card";

export function SessionRow({
  href,
  sessionId,
  topic,
  modeLabel,
  detail,
  when,
  active,
}: {
  href: string;
  sessionId: string;
  topic: string;
  modeLabel: string;
  detail: string;
  when: string;
  active: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <li className="group flex items-center gap-2 px-4 py-3 transition-colors hover:bg-sunken/50">
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3.5">
        <span className={`size-2 shrink-0 rounded-full ${active ? "bg-accent" : "bg-line-strong"}`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-medium">{topic}</span>
          <span className="block truncate text-[0.8125rem] text-ink-3">
            {detail} · {when}
          </span>
        </span>
        <Badge tone={active ? "accent" : "neutral"} className="hidden sm:inline-flex">
          {modeLabel}
        </Badge>
      </Link>
      {confirming ? (
        <span className="flex shrink-0 items-center gap-1 text-[0.8125rem]">
          <button
            type="button"
            disabled={pending}
            onClick={() => startTransition(() => deleteStudySession(sessionId))}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-bad hover:bg-bad-soft"
          >
            {pending && <Spinner className="size-3" />} Delete
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="rounded-full px-2.5 py-1 text-ink-3 hover:bg-sunken hover:text-ink">
            Keep
          </button>
        </span>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete session: ${topic}`}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-sunken hover:text-bad focus-visible:opacity-100"
          >
            <Trash2 className="size-4" />
          </button>
          <ArrowRight className="size-4 shrink-0 text-ink-3" aria-hidden />
        </>
      )}
    </li>
  );
}
