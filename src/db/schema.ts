import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  LearnerProfile,
  SessionMode,
  SessionProgress,
  Strictness,
  TeachingStyle,
  TutorColor,
  TutorIcon,
} from "@/lib/catalog";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

/** Login sessions. `id` is the SHA-256 of the cookie token, never the token itself. */
export const authSessions = sqliteTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

/**
 * Password reset links. `id` is the SHA-256 of the emailed token, never the
 * token itself, so a leaked database can't be used to reset anyone's password.
 * A row is deleted the moment it is used.
 */
export const passwordResetTokens = sqliteTable(
  "password_reset_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("password_reset_tokens_user_idx").on(t.userId)],
);

export const tutors = sqliteTable(
  "tutors",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    subject: text("subject").notNull(),
    course: text("course").notNull().default(""),
    level: text("level").notNull().default(""),
    icon: text("icon").$type<TutorIcon>().notNull(),
    color: text("color").$type<TutorColor>().notNull(),
    style: text("style").$type<TeachingStyle>().notNull(),
    strictness: text("strictness").$type<Strictness>().notNull(),
    instructions: text("instructions").notNull().default(""),
    profile: text("profile", { mode: "json" }).$type<LearnerProfile>().notNull(),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("tutors_user_idx").on(t.userId)],
);

export const studySessions = sqliteTable(
  "study_sessions",
  {
    id: text("id").primaryKey(),
    tutorId: text("tutor_id")
      .notNull()
      .references(() => tutors.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").$type<SessionMode>().notNull(),
    topic: text("topic").notNull(),
    status: text("status").$type<"active" | "completed">().notNull().default("active"),
    progress: text("progress", { mode: "json" }).$type<SessionProgress>().notNull(),
    /**
     * The system prompt is frozen when the session starts. Claude ties its
     * reasoning to the exact prompt it was produced under, so later profile
     * edits are appended to the conversation instead of rewriting this.
     */
    systemPrompt: text("system_prompt").notNull(),
    /** `tutors.updatedAt` as of the last time the tutor was told about the profile. */
    profileSyncedAt: integer("profile_synced_at", { mode: "timestamp_ms" }).notNull(),
    /** Set while a reply is being generated, so two tabs can't race. */
    generatingAt: integer("generating_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("study_sessions_tutor_idx").on(t.tutorId, t.updatedAt),
    index("study_sessions_user_idx").on(t.userId, t.updatedAt),
  ],
);

/**
 * The conversation, stored exactly as it is replayed to Claude: `content` is
 * an array of Messages-API content blocks. Rows are append-only.
 */
export const messages = sqliteTable(
  "messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: text("session_id")
      .notNull()
      .references(() => studySessions.id, { onDelete: "cascade" }),
    role: text("role").$type<"user" | "assistant">().notNull(),
    /**
     * text: something a person or the tutor said.
     * tool_results: the app answering the tutor's tool calls.
     * context: an app note to the tutor (e.g. "the profile changed").
     */
    kind: text("kind").$type<"text" | "tool_results" | "context">().notNull().default("text"),
    content: text("content", { mode: "json" }).$type<unknown[]>().notNull(),
    /** Shown to the student but never replayed to Claude (a declined message). */
    excluded: integer("excluded", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("messages_session_idx").on(t.sessionId, t.id)],
);

/** Fixed-window counters: daily message budgets, login and password reset throttling, streaks. */
export const counters = sqliteTable(
  "counters",
  {
    key: text("key").notNull(),
    window: text("window").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.window] })],
);

export type User = typeof users.$inferSelect;
export type Tutor = typeof tutors.$inferSelect;
export type StudySession = typeof studySessions.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
