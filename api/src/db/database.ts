import { fileURLToPath } from "node:url";

import { Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

import { CONFIG, type Config } from "../config.ts";
import * as schema from "./schema.ts";

export type Database = NodePgDatabase<typeof schema>;
export const DB = Symbol("DB");

/** `api/drizzle`, from both `src/db` (tests) and `dist/db` (runtime). */
const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

@Injectable()
class PoolHolder implements OnApplicationShutdown {
  readonly pool: pg.Pool;

  constructor(@Inject(CONFIG) config: Config) {
    this.pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 10 });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Module({
  providers: [
    PoolHolder,
    {
      provide: DB,
      inject: [PoolHolder],
      useFactory: async (holder: PoolHolder): Promise<Database> => {
        const db = drizzle(holder.pool, { schema });
        // Applied on every boot, idempotently: updating a self-hosted install
        // is "pull the new image and restart", with no manual migration step.
        await migrate(db, { migrationsFolder: MIGRATIONS });
        return db;
      },
    },
  ],
  exports: [DB],
})
export class DatabaseModule {}
