import { Global, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

import { AuthController } from "./auth/auth.controller.ts";
import { AuthService } from "./auth/auth.service.ts";
import { ProfileController } from "./auth/profile.controller.ts";
import { Cookies, SessionGuard } from "./auth/session.guard.ts";
import { BillingController } from "./billing/billing.controller.ts";
import { BillingService } from "./billing/billing.service.ts";
import { BILLING_PROVIDER, ManualBillingProvider, NoBillingProvider } from "./billing/provider.ts";
import { StripeBillingProvider } from "./billing/stripe.ts";
import { SubscriptionGuard } from "./billing/subscription.guard.ts";
import { AttemptLimiter } from "./common/attempt-limiter.ts";
import { EnvelopeInterceptor, ProblemFilter } from "./common/http.ts";
import { CONFIG, type Config, loadConfig } from "./config.ts";
import { DatabaseModule } from "./db/database.ts";
import { TenantInterceptor } from "./db/tenant.interceptor.ts";
import { HealthController } from "./health/health.controller.ts";
import { ConferenceController } from "./conference/conference.controller.ts";
import { ConferenceService } from "./conference/conference.service.ts";
import { WorkspaceController } from "./workspaces/workspace.controller.ts";
import { FinanceController } from "./finance/finance.controller.ts";
import { FinanceService } from "./finance/finance.service.ts";
import { LogoController } from "./logos/logo.controller.ts";
import { LogoService } from "./logos/logo.service.ts";
import { CronController } from "./market/cron.controller.ts";
import { MarketService } from "./market/market.service.ts";
import { MarketPulseInterceptor } from "./market/pulse.interceptor.ts";
import { PortfolioController } from "./portfolio/portfolio.controller.ts";
import { PortfolioService } from "./portfolio/portfolio.service.ts";
import { InvestimentosConferenciaController } from "./portfolio/conferencia.controller.ts";
import { InvestimentosConferencia } from "./portfolio/conferencia.service.ts";
import { VinculoController } from "./vinculo/vinculo.controller.ts";
import { AssistantController } from "./assistant/assistant.controller.ts";
import { AssistantService } from "./assistant/assistant.service.ts";
import { ConsentController } from "./consent/consent.controller.ts";
import { ConsentService } from "./consent/consent.service.ts";
import { ReportController } from "./report/report.controller.ts";
import { ReportService } from "./report/report.service.ts";
import { VinculoService } from "./vinculo/vinculo.service.ts";
import { InterestController } from "./interest/interest.controller.ts";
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
    InvestimentosConferenciaController,
    VinculoController,
    ConsentController,
    ReportController,
    AssistantController,
    FinanceController,
    WorkspaceController,
    ConferenceController,
    LogoController,
    TerminalController,
    CronController,
    InterestController,
  ],
  providers: [
    AuthService,
    Cookies,
    AttemptLimiter,
    MarketService,
    LogoService,
    PortfolioService,
    InvestimentosConferencia,
    VinculoService,
    ConsentService,
    ReportService,
    AssistantService,
    FinanceService,
    ConferenceService,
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
          : config.BILLING_PROVIDER === "none"
            ? new NoBillingProvider()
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
