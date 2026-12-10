import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";

import { MarketService } from "./market.service.ts";

/**
 * Serverless only (`MarketService.pulse` checks): each signed-in request is a
 * chance to start a due sync. Anonymous traffic never triggers one.
 */
@Injectable()
export class MarketPulseInterceptor implements NestInterceptor {
  constructor(@Inject(MarketService) private readonly market: MarketService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.switchToHttp().getRequest<{ auth?: unknown }>().auth) this.market.pulse();
    return next.handle();
  }
}
