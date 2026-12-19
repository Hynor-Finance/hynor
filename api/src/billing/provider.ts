/**
 * The payment provider behind Cloud subscriptions. The rest of the API only
 * talks to this interface: plugging Stripe, Mercado Pago or Asaas in is one
 * more implementation and one `BILLING_PROVIDER` value (`docs/12-cloud.md`).
 */

import { ServiceUnavailableException } from "@nestjs/common";

import type { Subscription, User } from "../db/schema.ts";
import type { Plan } from "./plans.ts";

/**
 * What a provider's webhook means for us, already verified and normalized.
 * The account is found through `providerCustomerId`, which `checkout` stored
 * before sending the person to pay — never through metadata the event carries.
 */
export type BillingEvent = {
  providerCustomerId: string;
  providerSubscriptionId: string;
  plan: Plan;
  status: Subscription["status"];
  currentPeriodEnd: Date | null;
};

export interface BillingProvider {
  readonly name: string;
  /**
   * Where to send the person to pay for `plan`. Returns the provider's id for
   * the customer, which the service stores so the webhook can find the account.
   */
  checkout(user: User, plan: Plan, subscription: Subscription | null): Promise<{ url: string; providerCustomerId: string }>;
  /** Where to change the card or cancel. */
  portal(user: User, subscription: Subscription): Promise<{ url: string }>;
  /** Verifies a webhook and translates it; `null` for events we ignore. */
  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<BillingEvent | null>;
  /** Stops future charges and forgets the customer, when the account is deleted. */
  cancel(subscription: Subscription): Promise<void>;
}

const NOT_YET = "O pagamento online ainda não está disponível. Fale com o suporte para ativar a sua assinatura.";

/**
 * No payment online: subscriptions are activated from the server with
 * `node dist/cli/subscription.js`. The interim until a provider is chosen.
 */
export class ManualBillingProvider implements BillingProvider {
  readonly name: string = "manual";

  checkout(): Promise<{ url: string; providerCustomerId: string }> {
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

/**
 * The local edition (self-hosted): no plans, no payment, every module open.
 * `BillingService` checks `name === "none"` and skips the subscription row.
 */
export class NoBillingProvider extends ManualBillingProvider {
  override readonly name = "none";
}

export const BILLING_PROVIDER = Symbol("BILLING_PROVIDER");
