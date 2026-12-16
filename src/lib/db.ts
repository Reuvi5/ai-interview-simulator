import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { env } from "./env";

export type Sql = NeonQueryFunction<false, false>;

let client: Sql | null = null;

export function sql(): Sql {
  if (!client) {
    if (!env.databaseUrl) throw new Error("DATABASE_URL is not configured");
    client = neon(env.databaseUrl);
  }
  return client;
}

/** Statements from db/schema.sql, in order. */
function schemaStatements(): string[] {
  const text = readFileSync(join(process.cwd(), "db", "schema.sql"), "utf8");
  return text
    .split(";")
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter((s) => s.length > 0);
}

let migrating: Promise<void> | null = null;

/**
 * Create any missing tables, in one round trip. Runs at most once per server
 * instance, and only after a query has already failed because a table was
 * missing, so the normal request path pays nothing for it.
 */
export function migrate(): Promise<void> {
  if (!migrating) {
    migrating = (async () => {
      const s = sql();
      await s.transaction(schemaStatements().map((statement) => s(statement)));
    })().catch((e) => {
      migrating = null;
      throw e;
    });
  }
  return migrating;
}

/**
 * A missing table, or a missing column after an update added one to
 * db/schema.sql. Every schema statement is idempotent, so running them all
 * again brings an older database up to date.
 */
function isMissingSchema(e: unknown): boolean {
  const code = (e as { code?: string } | null)?.code;
  const message = String((e as Error | null)?.message ?? "");
  return (
    code === "42P01" ||
    code === "42703" ||
    /relation .* does not exist/i.test(message) ||
    /column .* does not exist/i.test(message)
  );
}

/**
 * Run a database operation, creating the schema once if the tables have never
 * been created. Means a fresh deployment works even if whoever deployed it
 * skipped the migration step.
 */
export async function withDb(
  build: (s: Sql) => PromiseLike<unknown>,
): Promise<unknown> {
  try {
    return await build(sql());
  } catch (e) {
    if (!isMissingSchema(e)) throw e;
    await migrate();
    return await build(sql());
  }
}

/** The same, typed for a query that returns rows. */
export async function rowsOf<T>(build: (s: Sql) => PromiseLike<unknown>): Promise<T> {
  return (await withDb(build)) as T;
}
