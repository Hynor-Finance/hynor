/**
 * Attempt limits keyed by **what is being attacked** — an e-mail, an account —
 * not by who claims to be attacking.
 *
 * The per-IP throttler alone is not enough: the dashboard forwards
 * `X-Forwarded-For` untouched when the browser sends one (Next only fills it
 * when absent), so with the dashboard exposed directly an attacker picks a
 * fresh "IP" per request. However many addresses they invent, the eleventh
 * password guess against the same e-mail inside a minute is refused here.
 *
 * Counted in Postgres (`auth_attempts`), not in memory: on Vercel each request
 * may land on a different instance, and a counter per instance would let an
 * attacker spread guesses across them.
 */

import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { DB, type Database } from "../db/database.ts";
import { authAttempts } from "../db/schema.ts";
import { windowStart } from "./attempt-window.ts";

export const ATTEMPTS_PER_MINUTE = 10;

/** Old windows are swept now and then, by whichever request draws it. */
const SWEEP_CHANCE = 0.02;

@Injectable()
export class AttemptLimiter {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Counts one attempt; throws 429 past the limit. The ProblemFilter turns it into RFC 7807. */
  async check(key: string, limit = ATTEMPTS_PER_MINUTE, windowMs = 60_000): Promise<void> {
    const [row] = await this.db
      .insert(authAttempts)
      .values({ key, windowStart: windowStart(Date.now(), windowMs), count: 1 })
      .onConflictDoUpdate({
        target: [authAttempts.key, authAttempts.windowStart],
        set: { count: sql`${authAttempts.count} + 1` },
      })
      .returning({ count: authAttempts.count });

    if (Math.random() < SWEEP_CHANCE) {
      await this.db.delete(authAttempts).where(sql`${authAttempts.windowStart} < now() - interval '1 hour'`);
    }

    if ((row?.count ?? 0) > limit) {
      throw new HttpException(
        "Muitas tentativas seguidas para esta conta. Aguarde um minuto e tente de novo.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
