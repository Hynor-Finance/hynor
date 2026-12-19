import { Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import type pg from "pg";

import { CONFIG, type Config } from "../config.ts";
import * as schema from "./schema.ts";
import { migrateLocked } from "./migrate.ts";
import { TenantPool } from "./tenant.ts";

export type Database = NodePgDatabase<typeof schema>;
export const DB = Symbol("DB");

@Injectable()
class PoolHolder implements OnApplicationShutdown {
  readonly pool: pg.Pool;

  constructor(@Inject(CONFIG) config: Config) {
    // TenantPool tags every connection with the request's user, for RLS (`tenant.ts`).
    // On Vercel many small instances share the database's connection limit.
    const max = config.serverless ? 5 : 20;
    this.pool = new TenantPool({ connectionString: config.DATABASE_URL, max, idleTimeoutMillis: config.serverless ? 5_000 : 10_000 });
    // Lets Vercel close idle connections before it suspends the instance.
    if (config.serverless) attachDatabasePool(this.pool);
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
      "O DATABASE_URL precisa usar um papel sem SUPERUSER e sem BYPASSRLS: " +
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
        // Applied on every boot, idempotently, under an advisory lock.
        await migrateLocked(holder.pool);
        await assertRlsApplies(db);
        return db;
      },
    },
  ],
  exports: [DB],
})
export class DatabaseModule {}
