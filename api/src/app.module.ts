import { Global, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

import { AuthController } from "./auth/auth.controller.ts";
import { AuthService } from "./auth/auth.service.ts";
import { ProfileController } from "./auth/profile.controller.ts";
import { Cookies, SessionGuard } from "./auth/session.guard.ts";
import { BillingController } from "./billing/billing.controller.ts";
import { BillingService } from "./billing/billing.service.ts";
import { BILLING_PROVIDER, ManualBillingProvider } from "./billing/provider.ts";
import { StripeBillingProvider } from "./billing/stripe.ts";
import { SubscriptionGuard } from "./billing/subscription.guard.ts";
import { AttemptLimiter } from "./common/attempt-limiter.ts";
import { EnvelopeInterceptor, ProblemFilter } from "./common/http.ts";
import { CONFIG, type Config, loadConfig } from "./config.ts";
import { DatabaseModule } from "./db/database.ts";
import { TenantInterceptor } from "./db/tenant.ts";
import { HealthController } from "./health/health.controller.ts";
import { LogoController } from "./logos/logo.controller.ts";
import { LogoService } from "./logos/logo.service.ts";
import { CronController } from "./market/cron.controller.ts";
import { MarketService } from "./market/market.service.ts";
import { MarketPulseInterceptor } from "./market/pulse.interceptor.ts";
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
  controllers: [
    AuthController,
    ProfileController,
    BillingController,
    HealthController,
    PortfolioController,
    LogoController,
    TerminalController,
    CronController,
  ],
  providers: [
    AuthService,
    Cookies,
    AttemptLimiter,
    MarketService,
    LogoService,
    PortfolioService,
    TerminalService,
    BillingService,
    // `BILLING_PROVIDER` picks the implementation (`config.ts` requires the Stripe keys).
    {
      provide: BILLING_PROVIDER,
      inject: [CONFIG],
      useFactory: (config: Config) =>
        config.BILLING_PROVIDER === "stripe"
          ? new StripeBillingProvider({
              apiKey: config.STRIPE_API_KEY!,
              webhookSecret: config.STRIPE_WEBHOOK_SECRET!,
              appOrigin: config.appOrigin,
            })
          : new ManualBillingProvider(),
    },
    // Order matters: rate limit first, so a flood never reaches the database.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    // Cloud only: private routes need an active subscription (402 otherwise).
    { provide: APP_GUARD, useClass: SubscriptionGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
    // Serverless: signed-in requests start due market syncs (`MarketService.pulse`).
    { provide: APP_INTERCEPTOR, useClass: MarketPulseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
