import { timingSafeEqual } from "node:crypto";

import { Controller, Get, Headers, Inject, Param, ParseUUIDPipe, UnauthorizedException } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth, Public } from "../auth/session.guard.ts";
import { CONFIG, type Config } from "../config.ts";
import { ReportService } from "./report.service.ts";

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Controller("reports")
export class ReportController {
  constructor(
    @Inject(ReportService) private readonly reports: ReportService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  /** Vercel Cron, once a day (`vercel.json`): queues last month's e-mail and works the queue. */
  @Public()
  @SkipThrottle()
  @Get("cron")
  async cron(@Headers("authorization") authorization: string | undefined) {
    const secret = this.config.CRON_SECRET;
    if (!secret || !authorization || !sameSecret(authorization, `Bearer ${secret}`)) {
      throw new UnauthorizedException("Chamada de agendamento não autorizada.");
    }
    return this.reports.cron();
  }

  @Get()
  overview(@Auth() { user }: AuthContext) {
    return this.reports.overview(user.id);
  }

  @Get(":id")
  byId(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.reports.byId(user.id, id);
  }
}
