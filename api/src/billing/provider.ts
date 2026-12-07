/**
 * The payment provider behind Cloud subscriptions. The rest of the API only
 * talks to this interface: plugging Stripe, Mercado Pago or Asaas in is one
 * more implementation and one `BILLING_PROVIDER` value (`docs/12-cloud.md`).
 */

import { ServiceUnavailableException } from "@nestjs/common";

import type { Subscription, User } from "../db/schema.ts";
import type { Plan } from "./plans.ts";

/** What a provider's webhook means for us, already verified and normalized. */
export type BillingEvent = {
  userId: string;
  plan: Plan;
  status: Subscription["status"];
  currentPeriodEnd: Date | null;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
};

export interface BillingProvider {
  readonly name: string;
  /** Where to send the person to pay for `plan`. */
  checkout(user: User, plan: Plan): Promise<{ url: string }>;
  /** Where to change the card or cancel. */
  portal(user: User, subscription: Subscription): Promise<{ url: string }>;
  /** Verifies a webhook and translates it; `null` for events we ignore. */
  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<BillingEvent | null>;
  /** Stops future charges, when the account is deleted. */
  cancel(subscription: Subscription): Promise<void>;
}

const NOT_YET = "O pagamento online ainda não está disponível. Fale com o suporte para ativar a sua assinatura.";

/**
 * No payment online: subscriptions are activated from the server with
 * `node dist/cli/subscription.js`. The interim until a provider is chosen.
 */
export class ManualBillingProvider implements BillingProvider {
  readonly name = "manual";

  checkout(): Promise<{ url: string }> {
    return Promise.reject(new ServiceUnavailableException(NOT_YET));
  }

  portal(): Promise<{ url: string }> {
    return Promise.reject(new ServiceUnavailableException(NOT_YET));
  }

  parseWebhook(): Promise<BillingEvent | null> {
    return Promise.resolve(null);
  }

  cancel(): Promise<void> {
    return Promise.resolve();
  }
}

export const BILLING_PROVIDER = Symbol("BILLING_PROVIDER");
