import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:shrink-0";

const variants = {
  primary: "bg-ink text-paper hover:bg-ink/88 shadow-card",
  accent: "bg-accent text-accent-contrast hover:brightness-110 shadow-card",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink-3 hover:bg-sunken/60",
  ghost: "text-ink-2 hover:bg-sunken hover:text-ink",
  danger: "border border-bad/30 bg-surface text-bad hover:bg-bad-soft",
} as const;

const sizes = {
  sm: "h-8 px-3.5 text-[0.8125rem] [&_svg]:size-3.5",
  md: "h-10 px-5 text-sm [&_svg]:size-4",
  lg: "h-12 px-6 text-[0.9375rem] [&_svg]:size-[1.125rem]",
  icon: "size-9 [&_svg]:size-4",
} as const;

type Style = { variant?: keyof typeof variants; size?: keyof typeof sizes };

export function buttonClass({ variant = "primary", size = "md" }: Style = {}, className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant, size, className, type = "button", ...props }: ComponentProps<"button"> & Style) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />;
}

export function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & Style) {
  return <Link className={buttonClass({ variant, size }, className)} {...props} />;
}
