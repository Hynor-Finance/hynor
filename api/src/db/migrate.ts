/**
 * Migrations, without Nest: the API runs them on boot (`database.ts`) and the
 * database tests run them directly.
 */

import { fileURLToPath } from "node:url";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type pg from "pg";

import * as schema from "./schema.ts";

/**
 * `api/drizzle`, from both `src/db` (tests) and `dist/db` (runtime). A literal
 * on purpose: Vercel's file tracing follows it and ships the folder.
 */
const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

/** Any constant: identifies the migration lock among the database's advisory locks. */
const MIGRATION_LOCK = 7_340_412_019;

/**
 * Migrations under a database-wide lock. On Vercel two instances may start at
 * once; the second waits, then finds nothing left to apply.
 */
export async function migrateLocked(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    try {
      await migrate(drizzle(client, { schema }), { migrationsFolder: MIGRATIONS });
    } finally {
      await client.query("select pg_advisory_unlock($1)", [MIGRATION_LOCK]);
    }
  } finally {
    client.release();
  }
}
