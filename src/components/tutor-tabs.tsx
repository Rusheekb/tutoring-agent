"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function TutorTabs({ tutorId, name }: { tutorId: string; name: string }) {
  const pathname = usePathname();
  const base = `/app/tutors/${tutorId}`;
  const tabs = [
    { href: base, label: "Study" },
    { href: `${base}/profile`, label: `What ${name} knows` },
    { href: `${base}/settings`, label: "Settings" },
  ];
  return (
    <nav aria-label="Tutor sections" className="-mb-px flex gap-6 overflow-x-auto">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-b-2 pb-3 text-sm whitespace-nowrap transition-colors",
              active ? "border-accent font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
