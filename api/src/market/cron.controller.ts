import { timingSafeEqual } from "node:crypto";

import { Controller, Get, Headers, Inject, UnauthorizedException } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";

import { Public } from "../auth/session.guard.ts";
import { CONFIG, type Config } from "../config.ts";
import { MarketService } from "./market.service.ts";

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * `GET /api/market/cron`, called by Vercel Cron once a day (`vercel.json`): a
 * full sync even if nobody opened the dashboard, so the history has no holes.
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is refused.
 */
@Controller("market")
export class CronController {
  constructor(
    @Inject(MarketService) private readonly market: MarketService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  @Public()
  @SkipThrottle()
  @Get("cron")
  async cron(@Headers("authorization") authorization: string | undefined) {
    const secret = this.config.CRON_SECRET;
    if (!secret || !authorization || !sameSecret(authorization, `Bearer ${secret}`)) {
      throw new UnauthorizedException("Chamada de agendamento não autorizada.");
    }
    await this.market.sync();
    return { status: "synced" as const };
  }
}
