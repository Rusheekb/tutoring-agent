import "server-only";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Turso in production, a plain SQLite file in development. Same driver, same
 * SQL, so nothing else in the app knows the difference.
 */
export function databaseConfig() {
  const url = process.env.TURSO_DATABASE_URL?.trim() || "file:./local.db";
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;
  return { url, authToken };
}

const globalForDb = globalThis as unknown as { __lyceumDb?: ReturnType<typeof create> };

function create() {
  const client = createClient(databaseConfig());
  return drizzle(client, { schema });
}

// Reuse one client across hot reloads in development.
export const db = globalForDb.__lyceumDb ?? create();
if (process.env.NODE_ENV !== "production") globalForDb.__lyceumDb = db;

export { schema };
