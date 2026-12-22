import Link from "next/link";
import { APP_NAME } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label={`${APP_NAME} home`}>
      <span className="relative inline-flex size-7 items-center justify-center rounded-lg bg-ink text-paper shadow-card">
        <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
          <path d="M11 8.5v15h10.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="21.5" cy="10.5" r="2.2" className="fill-accent transition-transform duration-300 group-hover:-translate-y-0.5" />
        </svg>
      </span>
      <span className="display text-[1.4rem] leading-none tracking-tight">{APP_NAME}</span>
    </Link>
  );
}
