import { Global, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

import { AuthController } from "./auth/auth.controller.ts";
import { AuthService } from "./auth/auth.service.ts";
import { ProfileController } from "./auth/profile.controller.ts";
import { Cookies, SessionGuard } from "./auth/session.guard.ts";
import { AttemptLimiter } from "./common/attempt-limiter.ts";
import { EnvelopeInterceptor, ProblemFilter } from "./common/http.ts";
import { CONFIG, loadConfig } from "./config.ts";
import { DatabaseModule } from "./db/database.ts";
import { HealthController } from "./health/health.controller.ts";
import { LogoController } from "./logos/logo.controller.ts";
import { LogoService } from "./logos/logo.service.ts";
import { MarketService } from "./market/market.service.ts";
import { PortfolioController } from "./portfolio/portfolio.controller.ts";
import { PortfolioService } from "./portfolio/portfolio.service.ts";
import { TerminalService } from "./market/terminal.service.ts";
import { TerminalController } from "./terminal/terminal.controller.ts";

@Global()
@Module({
  providers: [{ provide: CONFIG, useFactory: () => loadConfig() }],
  exports: [CONFIG],
})
class ConfigModule {}

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    // Generous for normal use; the auth routes tighten it with @Throttle.
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 300 }]),
  ],
  controllers: [AuthController, ProfileController, HealthController, PortfolioController, LogoController, TerminalController],
  providers: [
    AuthService,
    Cookies,
    AttemptLimiter,
    MarketService,
    LogoService,
    PortfolioService,
    TerminalService,
    // Order matters: rate limit first, so a flood never reaches the database.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
