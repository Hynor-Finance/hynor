import { Body, Controller, Get, Inject, Post } from "@nestjs/common";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import { SUBSCRIPTION_PLANS } from "../db/schema.ts";
import { BillingService } from "./billing.service.ts";
import { WithoutSubscription } from "./subscription.guard.ts";

const CheckoutBody = z.object({ plan: z.enum(SUBSCRIPTION_PLANS, "Escolha o plano mensal ou anual.") });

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
}
