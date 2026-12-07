import { fileURLToPath } from "node:url";

import { Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import type pg from "pg";

import { CONFIG, type Config } from "../config.ts";
import * as schema from "./schema.ts";
import { TenantPool } from "./tenant.ts";

export type Database = NodePgDatabase<typeof schema>;
export const DB = Symbol("DB");

/** `api/drizzle`, from both `src/db` (tests) and `dist/db` (runtime). */
const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

@Injectable()
class PoolHolder implements OnApplicationShutdown {
  readonly pool: pg.Pool;

  constructor(@Inject(CONFIG) config: Config) {
    // TenantPool tags every connection with the request's user, for RLS (`tenant.ts`).
    this.pool = new TenantPool({ connectionString: config.DATABASE_URL, max: config.cloud ? 20 : 10 });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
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
        await migrate(db, { migrationsFolder: MIGRATIONS });
        if (config.cloud) await assertRlsApplies(db);
        return db;
      },
    },
  ],
  exports: [DB],
})
export class DatabaseModule {}
