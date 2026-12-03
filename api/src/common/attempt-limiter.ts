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
 * In memory, like the throttler: one API process per install.
 */

import { HttpException, HttpStatus, Injectable, type OnModuleDestroy } from "@nestjs/common";

import { AttemptWindow } from "./attempt-window.ts";

export const ATTEMPTS_PER_MINUTE = 10;

@Injectable()
export class AttemptLimiter implements OnModuleDestroy {
  private readonly window = new AttemptWindow();
  private readonly sweeper = setInterval(() => this.window.sweep(), 60_000).unref();

  /** Throws 429 past the limit. The ProblemFilter turns it into RFC 7807. */
  check(key: string, limit = ATTEMPTS_PER_MINUTE, windowMs = 60_000): void {
    if (!this.window.hit(key, limit, windowMs)) {
      throw new HttpException(
        "Muitas tentativas seguidas para esta conta. Aguarde um minuto e tente de novo.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
