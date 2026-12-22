import {
  Atom,
  BookOpen,
  Brain,
  Calculator,
  CodeXml,
  Dna,
  Feather,
  FlaskConical,
  Globe,
  Landmark,
  Languages,
  Music,
  Palette,
  Scale,
  Sigma,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { TUTOR_COLORS, type TutorColor, type TutorIcon } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const ICONS: Record<TutorIcon, LucideIcon> = {
  sigma: Sigma,
  calculator: Calculator,
  atom: Atom,
  flask: FlaskConical,
  dna: Dna,
  code: CodeXml,
  book: BookOpen,
  feather: Feather,
  languages: Languages,
  globe: Globe,
  landmark: Landmark,
  scale: Scale,
  chart: TrendingUp,
  brain: Brain,
  music: Music,
  palette: Palette,
};

/** Inline style that gives an element (with the `tint` class) a tutor's accent colour. */
export function tint(color: TutorColor): CSSProperties {
  const { hue, chroma } = TUTOR_COLORS[color] ?? TUTOR_COLORS.ultramarine;
  return { "--th": hue, "--tc": chroma } as CSSProperties;
}

const sizes = {
  sm: "size-8 rounded-[10px] [&_svg]:size-4",
  md: "size-11 rounded-[14px] [&_svg]:size-5",
  lg: "size-14 rounded-[18px] [&_svg]:size-6",
  xl: "size-[4.5rem] rounded-[22px] [&_svg]:size-8",
};

/** A tutor's face: its icon on its colour. */
export function TutorMark({
  icon,
  color,
  size = "md",
  className,
}: {
  icon: TutorIcon;
  color: TutorColor;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const Icon = ICONS[icon] ?? Sigma;
  return (
    <span
      aria-hidden
      style={tint(color)}
      className={cn(
        "tint relative inline-flex shrink-0 items-center justify-center bg-accent text-accent-contrast shadow-[inset_0_1px_0_rgb(255_255_255/0.25),inset_0_-8px_16px_rgb(0_0_0/0.12)]",
        sizes[size],
        className,
      )}
    >
      <Icon strokeWidth={1.75} />
    </span>
  );
}
