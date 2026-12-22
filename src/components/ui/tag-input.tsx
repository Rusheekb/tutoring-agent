"use client";

import { Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { PROFILE_LIMITS, type ProfileItem } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const makeId = () => Math.random().toString(36).slice(2, 12);

/** Add-and-remove list of short phrases (struggles, strengths). */
export function TagInput({
  items,
  onChange,
  placeholder,
  tone,
  tutorName,
  label,
}: {
  items: ProfileItem[];
  onChange: (items: ProfileItem[]) => void;
  placeholder: string;
  tone: "bad" | "good";
  /** When set, items the tutor added are attributed to it. */
  tutorName?: string;
  label: string;
}) {
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const full = items.length >= PROFILE_LIMITS.items;

  function add() {
    const text = draft.trim().slice(0, PROFILE_LIMITS.itemLength);
    if (!text || full) return;
    if (!items.some((item) => item.text.toLowerCase() === text.toLowerCase())) {
      onChange([...items, { id: makeId(), text, source: "you", addedAt: Date.now() }]);
    }
    setDraft("");
  }

  const chip = tone === "bad" ? "border-bad/20 bg-bad-soft text-bad" : "border-good/20 bg-good-soft text-good";

  return (
    <div>
      {items.length > 0 && (
        <ul className="mb-2.5 flex flex-wrap gap-2" aria-label={label}>
          {items.map((item) => (
            <li
              key={item.id}
              className={cn(
                "inline-flex max-w-full items-center gap-1.5 rounded-full border py-1 pr-1 pl-3 text-[0.8125rem]",
                item.source === "tutor" ? "border-accent-line bg-accent-soft text-accent-ink" : chip,
              )}
            >
              <span className="truncate">{item.text}</span>
              {item.source === "tutor" && tutorName && <span className="shrink-0 text-xs opacity-70">· noted by {tutorName}</span>}
              <button
                type="button"
                onClick={() => onChange(items.filter((other) => other.id !== item.id))}
                aria-label={`Remove ${item.text}`}
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-full opacity-60 transition-opacity hover:bg-ink/10 hover:opacity-100"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <input
          id={inputId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          maxLength={PROFILE_LIMITS.itemLength}
          disabled={full}
          placeholder={full ? "That's plenty. Remove one to add another." : placeholder}
          className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3.5 text-sm shadow-card outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ink-3 focus:border-accent focus:ring-4 focus:ring-accent/15 disabled:opacity-60"
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim() || full}
          aria-label={`Add to ${label}`}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-ink-2 shadow-card transition-colors hover:border-ink-3 hover:text-ink disabled:opacity-40"
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}
