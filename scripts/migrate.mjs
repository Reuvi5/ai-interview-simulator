#!/usr/bin/env node
/**
 * Creates or updates the database schema.
 *
 *   npm run db:migrate          (reads .env.local)
 *   DATABASE_URL=... node scripts/migrate.mjs
 *
 * Every statement in db/schema.sql is idempotent, so running this twice is
 * harmless. The app also creates the schema by itself the first time a query
 * finds the tables missing, so this script is a convenience rather than a
 * required deployment step.
 */
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const url = process.env.DATABASE_URL;

if (!url) {
  console.error("DATABASE_URL is not set. Put it in .env.local or pass it on the command line.");
  process.exit(1);
}

const statements = readFileSync(join(root, "db", "schema.sql"), "utf8")
  .split(";")
  .map((chunk) =>
    chunk
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .trim(),
  )
  .filter(Boolean);

const sql = neon(url);
let done = 0;

for (const statement of statements) {
  const name = statement.split("\n")[0].slice(0, 70);
  try {
    await sql(statement);
    done += 1;
    console.log(`  ok   ${name}`);
  } catch (e) {
    console.error(`  FAIL ${name}`);
    console.error(`       ${e.message}`);
    process.exit(1);
  }
}

console.log(`\n${done} statement${done === 1 ? "" : "s"} applied. The database is ready.`);
