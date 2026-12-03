import { Controller, Get, Inject, ServiceUnavailableException } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { sql } from "drizzle-orm";

import { Public } from "../auth/session.guard.ts";
import { DB, type Database } from "../db/database.ts";

/** Probed by the container healthcheck: up only when the database answers. */
@Controller("health")
export class HealthController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Public()
  @SkipThrottle()
  @Get()
  async health() {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException("Banco de dados indisponível.");
    }
    return { status: "ok" as const };
  }
}
