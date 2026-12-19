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
import { allows } from "./access.ts";
import { BillingService } from "./billing.service.ts";
import { OFFER_INFO, type Module } from "./plans.ts";

const WITHOUT_SUBSCRIPTION = "billing:without-subscription";

/**
 * Reachable with a lapsed or pending subscription: the account itself, the
 * subscription page and the backup download. Nobody loses their data for not
 * paying.
 */
export const WithoutSubscription = () => SetMetadata(WITHOUT_SUBSCRIPTION, true);

const REQUIRES_MODULE = "billing:requires-module";

/**
 * The product a controller belongs to. Its routes need a plan that includes
 * the module (`modulesOf`), not just any active subscription.
 */
export const RequiresModule = (...modules: [Module, ...Module[]]) => SetMetadata(REQUIRES_MODULE, modules);

export const BOTH_REQUIRED_MESSAGE = "O vínculo entre Finanças e Investimentos faz parte do plano Conjunto.";

export const PAYMENT_REQUIRED_MESSAGE = "Sua assinatura do Hynor não está ativa.";

export function moduleMissingMessage(module: Module): string {
  return `Seu plano não inclui o Hynor ${OFFER_INFO[module].label}. Troque para o Conjunto ou assine o ${OFFER_INFO[module].label}.`;
}

/**
 * Cloud only, after `SessionGuard`: a private route needs a subscription that
 * `accessOf` allows and, under `RequiresModule`, a plan with that module.
 * Answers 402, which the dashboard turns into `/assinatura`.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(WITHOUT_SUBSCRIPTION, targets)) return true;

    const auth = context.switchToHttp().getRequest<{ auth?: AuthContext }>().auth;
    // SessionGuard already refused anonymous requests to private routes.
    if (!auth) return true;
    const required = this.reflector.getAllAndOverride<Module[] | undefined>(REQUIRES_MODULE, targets);
    if (!required) {
      if (allows(await this.billing.access(auth.user.id))) return true;
      throw new HttpException(PAYMENT_REQUIRED_MESSAGE, HttpStatus.PAYMENT_REQUIRED);
    }
    const modules = await this.billing.modules(auth.user.id);
    const missing = required.find((module) => !modules.includes(module));
    if (!missing) return true;
    throw new HttpException(
      modules.length === 0 ? PAYMENT_REQUIRED_MESSAGE : required.length > 1 ? BOTH_REQUIRED_MESSAGE : moduleMissingMessage(missing),
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
