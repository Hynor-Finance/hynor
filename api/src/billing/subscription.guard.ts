import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import type { AuthContext } from "../auth/auth.service.ts";
import { IS_PUBLIC } from "../auth/public.ts";
import { CONFIG, type Config } from "../config.ts";
import { allows } from "./access.ts";
import { BillingService } from "./billing.service.ts";

const WITHOUT_SUBSCRIPTION = "billing:without-subscription";

/**
 * Reachable with a lapsed or pending subscription: the account itself, the
 * subscription page and the backup download. Nobody loses their data for not
 * paying.
 */
export const WithoutSubscription = () => SetMetadata(WITHOUT_SUBSCRIPTION, true);

export const PAYMENT_REQUIRED_MESSAGE = "Sua assinatura do Hynor Cloud não está ativa.";

/**
 * Cloud only, after `SessionGuard`: a private route needs a subscription that
 * `accessOf` allows. Answers 402, which the dashboard turns into `/assinatura`.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.config.cloud) return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(WITHOUT_SUBSCRIPTION, targets)) return true;

    const auth = context.switchToHttp().getRequest<{ auth?: AuthContext }>().auth;
    // SessionGuard already refused anonymous requests to private routes.
    if (!auth) return true;
    if (allows(await this.billing.access(auth.user.id))) return true;
    throw new HttpException(PAYMENT_REQUIRED_MESSAGE, HttpStatus.PAYMENT_REQUIRED);
  }
}
