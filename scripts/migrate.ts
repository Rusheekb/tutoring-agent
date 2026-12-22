/**
 * Applies pending migrations from ./drizzle. Runs before `dev` and `build`,
 * so a fresh clone or a new deploy always has an up-to-date schema.
 */
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim() || "file:./local.db";
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;
  // A serverless host has no disk to keep a SQLite file on: every request would see an empty database.
  if (url.startsWith("file:") && (process.env.VERCEL || process.env.NETLIFY)) {
    throw new Error("TURSO_DATABASE_URL is not set. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to this deployment's environment variables.");
  }
  const client = createClient({ url, authToken });
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  client.close();
  const where = url.startsWith("file:") ? url : new URL(url).host;
  console.log(`✓ Database migrated (${where})`);
}

main().catch((error) => {
  console.error("✗ Database migration failed");
  console.error(error);
  process.exit(1);
});
