import { z } from "zod";
import {
  LEVELS,
  PROFILE_LIMITS,
  SESSION_MODE_KEYS,
  STRICTNESS_KEYS,
  TEACHING_STYLE_KEYS,
  TUTOR_COLOR_KEYS,
  TUTOR_ICONS,
  type LearnerProfile,
  type ProfileItem,
} from "@/lib/catalog";

const line = (max: number) => z.string().trim().max(max);
// Tidy first, then check: a pasted address with a trailing space is still a valid address.
const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email"));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");

export const signupSchema = z.object({
  name: line(60).min(1, "Tell us your name"),
  email,
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password").max(200),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(1).max(200),
  password: signupSchema.shape.password,
});

export const tutorSchema = z.object({
  name: line(40).min(1, "Give your tutor a name"),
  subject: line(60).min(1, "What subject is this tutor for?"),
  course: line(80),
  level: z.union([z.enum(LEVELS), z.literal("")]),
  icon: z.enum(TUTOR_ICONS),
  color: z.enum(TUTOR_COLOR_KEYS),
  style: z.enum(TEACHING_STYLE_KEYS),
  strictness: z.enum(STRICTNESS_KEYS),
  instructions: line(1000),
});
export type TutorInput = z.infer<typeof tutorSchema>;

const profileItem = z.object({
  id: z.string().min(1).max(40),
  text: line(PROFILE_LIMITS.itemLength).min(1),
  source: z.enum(["you", "tutor"]),
  addedAt: z.number().int().nonnegative(),
});

export const profileSchema = z.object({
  currentGrade: line(24),
  targetGrade: line(24),
  goal: line(200),
  struggles: z.array(profileItem).max(PROFILE_LIMITS.items),
  strengths: z.array(profileItem).max(PROFILE_LIMITS.items),
  exams: z
    .array(z.object({ id: z.string().min(1).max(40), name: line(80).min(1), date: isoDate }))
    .max(PROFILE_LIMITS.exams),
  scores: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: line(80).min(1),
        score: line(24).min(1),
        date: z.union([isoDate, z.literal("")]),
      }),
    )
    .max(PROFILE_LIMITS.scores),
  notes: line(PROFILE_LIMITS.notes),
}) satisfies z.ZodType<LearnerProfile>;

export const newSessionSchema = z.object({
  mode: z.enum(SESSION_MODE_KEYS),
  topic: line(300).min(2, "Say what you want to work on"),
});

export const chatMessageSchema = z.object({
  text: z.string().trim().min(1).max(4000).optional(),
});

/** Case- and whitespace-insensitive identity for profile items. */
export function itemKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

export function dedupeItems(items: ProfileItem[]): ProfileItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = itemKey(item.text);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Turns a zod error into `{ field: message }` for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
