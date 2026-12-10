import { fileURLToPath } from "node:url";

import { Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import type pg from "pg";

import { CONFIG, type Config } from "../config.ts";
import * as schema from "./schema.ts";
import { TenantPool } from "./tenant.ts";

export type Database = NodePgDatabase<typeof schema>;
export const DB = Symbol("DB");

/**
 * `api/drizzle`, from both `src/db` (tests) and `dist/db` (runtime). A literal
 * on purpose: Vercel's file tracing follows it and ships the folder.
 */
const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

@Injectable()
class PoolHolder implements OnApplicationShutdown {
  readonly pool: pg.Pool;

  constructor(@Inject(CONFIG) config: Config) {
    // TenantPool tags every connection with the request's user, for RLS (`tenant.ts`).
    // On Vercel many small instances share the database's connection limit.
    const max = config.serverless ? 5 : config.cloud ? 20 : 10;
    this.pool = new TenantPool({ connectionString: config.DATABASE_URL, max, idleTimeoutMillis: config.serverless ? 5_000 : 10_000 });
    // Lets Vercel close idle connections before it suspends the instance.
    if (config.serverless) attachDatabasePool(this.pool);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

/** Any constant: identifies the migration lock among the database's advisory locks. */
const MIGRATION_LOCK = 7_340_412_019;

/**
 * Migrations under a database-wide lock. On Vercel two instances may start at
 * once; the second waits, then finds nothing left to apply.
 */
async function migrateLocked(pool: pg.Pool): Promise<void> {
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

/**
 * Superusers and BYPASSRLS roles skip Row-Level Security entirely. In the Cloud
 * that would leave the application filter as the only wall between customers,
 * so the API refuses to start instead (`docs/12-cloud.md`).
 */
async function assertRlsApplies(db: Database): Promise<void> {
  const { rows } = await db.execute<{ rolsuper: boolean; rolbypassrls: boolean }>(
    sql`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
  );
  const role = rows[0];
  if (!role || role.rolsuper || role.rolbypassrls) {
    throw new Error(
      "HYNOR_EDITION=cloud exige que o DATABASE_URL use um papel sem SUPERUSER e sem BYPASSRLS: " +
        "senão o isolamento entre clientes no banco (RLS) não vale. Veja docs/12-cloud.md.",
    );
  }
}

@Module({
  providers: [
    PoolHolder,
    {
      provide: DB,
      inject: [PoolHolder, CONFIG],
      useFactory: async (holder: PoolHolder, config: Config): Promise<Database> => {
        const db = drizzle(holder.pool, { schema });
        // Applied on every boot, idempotently: updating a self-hosted install
        // is "pull the new image and restart", with no manual migration step.
        await migrateLocked(holder.pool);
        if (config.cloud) await assertRlsApplies(db);
        return db;
      },
    },
  ],
  exports: [DB],
})
export class DatabaseModule {}
