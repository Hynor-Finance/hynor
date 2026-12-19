import { Body, Controller, Get, HttpCode, Inject, Post, Req } from "@nestjs/common";
import type { RawBodyRequest } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Request } from "express";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Public } from "../auth/public.ts";
import { Auth } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import { SUBSCRIPTION_PLANS } from "./plans.ts";
import { BillingService } from "./billing.service.ts";
import { WithoutSubscription } from "./subscription.guard.ts";

const CheckoutBody = z.object({ plan: z.enum(SUBSCRIPTION_PLANS, "Escolha Finanças, Investimentos ou Conjunto, mensal ou anual.") });

/** `/billing`: the subscription page. Open with or without an active subscription. */
@WithoutSubscription()
@Controller("billing")
export class BillingController {
  constructor(@Inject(BillingService) private readonly billing: BillingService) {}

  @Get()
  view(@Auth() { user }: AuthContext) {
    return this.billing.view(user.id);
  }

  @Post("checkout")
  checkout(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.billing.checkout(user, parseBody(CheckoutBody, body).plan);
  }

  @Post("portal")
  portal(@Auth() { user }: AuthContext) {
    return this.billing.portal(user);
  }

  /**
   * The payment provider's webhook. Public, but nothing happens unless the
   * signature over the raw body checks out (`provider.parseWebhook`).
   */
  @Public()
  @SkipThrottle()
  @HttpCode(200)
  @Post("webhook")
  async webhook(@Req() request: RawBodyRequest<Request>) {
    await this.billing.webhook(request.rawBody ?? Buffer.alloc(0), request.headers);
    return { received: true };
  }
}
