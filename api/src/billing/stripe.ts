/**
 * Stripe behind the Hynor subscriptions (`docs/12-cloud.md`, "Stripe").
 *
 * - Checkout Session in `subscription` mode to pay, Customer Portal to change
 *   the card, switch plans or cancel. Payment methods come from the Stripe
 *   Dashboard, never from code.
 * - Prices are found by lookup key (`STRIPE_LOOKUP_KEYS`), created once by
 *   `node dist/cli/stripe-setup.js`. No price id lives in the `.env`.
 * - Every webhook is verified, then the subscription is read back from Stripe
 *   and copied whole: events may arrive late or out of order, the state read
 *   at that moment is always the latest.
 */

import { BadRequestException, Logger } from "@nestjs/common";
import Stripe from "stripe";

import type { Subscription, User } from "../db/schema.ts";
import { SUBSCRIPTION_PLANS, planFor, type Offer, type Plan } from "./plans.ts";
import type { BillingEvent, BillingProvider } from "./provider.ts";

/** The founder promotion code, typed at checkout (`cli/stripe-setup.ts`). */
export const FOUNDER_CODE = "FUNDADOR";

/** `financas-monthly` → `hynor_financas_monthly`. One Stripe price per plan. */
export const STRIPE_LOOKUP_KEYS = Object.fromEntries(
  SUBSCRIPTION_PLANS.map((plan) => [plan, `hynor_${plan.replace("-", "_")}`]),
) as Record<Plan, string>;

/** One Stripe product per offer, so the portal can switch between them. */
export const STRIPE_PRODUCT_IDS: Record<Offer, string> = {
  financas: "hynor_financas",
  investimentos: "hynor_investimentos",
  personal: "hynor_personal",
};

const PLAN_BY_LOOKUP_KEY = new Map(Object.entries(STRIPE_LOOKUP_KEYS).map(([plan, key]) => [key, plan as Plan]));

/**
 * The plan a Stripe price stands for: its lookup key. A price without one of
 * ours (made by hand in the Dashboard) counts as Conjunto at its interval, the
 * plan that opens everything, so a paying customer is never locked out.
 */
export function planOfPrice(price: Pick<Stripe.Price, "lookup_key" | "recurring">): Plan {
  const known = price.lookup_key ? PLAN_BY_LOOKUP_KEY.get(price.lookup_key) : undefined;
  return known ?? planFor("personal", price.recurring?.interval === "year" ? "year" : "month");
}

/**
 * The events the endpoint must be subscribed to, and nothing else. The setup
 * CLI registers exactly this list.
 */
export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
  "charge.dispute.created",
  "charge.refunded",
  "radar.early_fraud_warning.created",
] as const;

/** Marks the Customer Portal configuration the setup CLI created. */
export const STRIPE_PORTAL_METADATA = { key: "hynor", value: "cloud" } as const;

/** Days a failed renewal keeps the dashboard open while Stripe retries the card. */
export const PAST_DUE_GRACE_DAYS = 7;

const DAY = 24 * 60 * 60 * 1000;

/** Tags our sessions in the Stripe Dashboard (Checkout → integration). */
const INTEGRATION_IDENTIFIER = "hynor_cloud_checkout_qvbmtrzk";

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/**
 * A Stripe subscription as our `subscriptions` row. Pure, for the tests.
 *
 * `currentPeriodEnd` is "paid until": for a failed renewal Stripe has already
 * moved the period forward, so the paid part ended at the period's start, plus
 * a few days of grace while the card is retried.
 */
export function eventFromSubscription(subscription: Stripe.Subscription): BillingEvent {
  const item = subscription.items.data[0];
  if (!item) throw new Error(`Assinatura ${subscription.id} sem item.`);
  const periodStart = new Date(item.current_period_start * 1000);
  const periodEnd = new Date(item.current_period_end * 1000);
  const plan = planOfPrice(item.price);

  let status: Subscription["status"];
  let currentPeriodEnd: Date | null;
  switch (subscription.status) {
    case "active":
    case "trialing":
      status = "active";
      currentPeriodEnd = periodEnd;
      break;
    case "past_due":
    case "unpaid":
    case "paused":
      status = "past_due";
      currentPeriodEnd = new Date(periodStart.getTime() + PAST_DUE_GRACE_DAYS * DAY);
      break;
    case "canceled":
      status = "canceled";
      // At the period's end for a normal cancellation; now when Stripe gave up
      // on the card or the account was deleted.
      currentPeriodEnd = subscription.ended_at ? new Date(subscription.ended_at * 1000) : periodEnd;
      break;
    default:
      // `incomplete` and `incomplete_expired`: the first payment never went through.
      status = "pending";
      currentPeriodEnd = null;
  }

  const customer = idOf(subscription.customer);
  if (!customer) throw new Error(`Assinatura ${subscription.id} sem cliente.`);
  return { providerCustomerId: customer, providerSubscriptionId: subscription.id, plan, status, currentPeriodEnd };
}

export type StripeOptions = { apiKey: string; webhookSecret: string; appOrigin: string };

export class StripeBillingProvider implements BillingProvider {
  readonly name = "stripe";
  private readonly logger = new Logger("Stripe");
  private readonly stripe: Stripe;
  private readonly prices = new Map<Plan, string>();
  private portalConfiguration: string | null | undefined;

  private readonly options: StripeOptions;

  // No parameter properties: the tests run this file through Node's type stripping.
  constructor(options: StripeOptions, client?: Stripe) {
    this.options = options;
    // The SDK pins the API version it was built for; bumping the SDK is the upgrade.
    this.stripe = client ?? new Stripe(options.apiKey, { maxNetworkRetries: 2, appInfo: { name: "Hynor" } });
  }

  private async priceOf(plan: Plan): Promise<string> {
    const cached = this.prices.get(plan);
    if (cached) return cached;
    const { data } = await this.stripe.prices.list({ lookup_keys: [STRIPE_LOOKUP_KEYS[plan]], active: true, limit: 1 });
    const price = data[0];
    if (!price) {
      throw new Error(`Preço ${STRIPE_LOOKUP_KEYS[plan]} não existe na Stripe. Rode node dist/cli/stripe-setup.js.`);
    }
    this.prices.set(plan, price.id);
    return price.id;
  }

  private async customerOf(user: User, subscription: Subscription | null): Promise<string> {
    if (subscription?.provider === this.name && subscription.providerCustomerId) return subscription.providerCustomerId;
    const customer = await this.stripe.customers.create(
      // The metadata is for a human reading the Stripe Dashboard; webhooks find
      // the account by the customer id stored on our side.
      { email: user.email, name: user.name, preferred_locales: ["pt-BR"], metadata: { hynor_user_id: user.id } },
      // A double click within 24 h reuses the same customer.
      { idempotencyKey: `hynor-customer-${user.id}` },
    );
    return customer.id;
  }

  async checkout(user: User, plan: Plan, subscription: Subscription | null) {
    const customer = await this.customerOf(user, subscription);
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price: await this.priceOf(plan), quantity: 1 }],
      // The founder code (and any later one) is typed on Stripe's page.
      allow_promotion_codes: true,
      locale: "pt-BR",
      integration_identifier: INTEGRATION_IDENTIFIER,
      success_url: `${this.options.appOrigin}/assinatura?pagamento=confirmando`,
      cancel_url: `${this.options.appOrigin}/assinatura`,
    });
    if (!session.url) throw new Error("A Stripe não devolveu o endereço do pagamento.");
    return { url: session.url, providerCustomerId: customer };
  }

  /** The portal configuration from the setup CLI; the account default when there is none. */
  private async portalConfigurationId(): Promise<string | undefined> {
    if (this.portalConfiguration === undefined) {
      const { data } = await this.stripe.billingPortal.configurations.list({ active: true, limit: 100 });
      const ours = data.find((config) => config.metadata?.[STRIPE_PORTAL_METADATA.key] === STRIPE_PORTAL_METADATA.value);
      this.portalConfiguration = ours?.id ?? null;
    }
    return this.portalConfiguration ?? undefined;
  }

  async portal(_user: User, subscription: Subscription) {
    if (!subscription.providerCustomerId) throw new BadRequestException("Esta conta ainda não tem assinatura na Stripe.");
    const session = await this.stripe.billingPortal.sessions.create({
      customer: subscription.providerCustomerId,
      configuration: await this.portalConfigurationId(),
      locale: "pt-BR",
      return_url: `${this.options.appOrigin}/perfil`,
    });
    return { url: session.url };
  }

  async parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>) {
    const signature = headers["stripe-signature"];
    if (typeof signature !== "string") throw new BadRequestException("Assinatura do webhook ausente.");
    let event: Stripe.Event;
    try {
      event = await this.stripe.webhooks.constructEventAsync(rawBody, signature, this.options.webhookSecret);
    } catch {
      throw new BadRequestException("Assinatura do webhook inválida.");
    }

    const subscriptionId = this.subscriptionIdOf(event);
    if (!subscriptionId) return null;
    const subscription = await this.stripe.subscriptions.retrieve(subscriptionId);
    return eventFromSubscription(subscription);
  }

  /** The subscription an event is about, or null for events that only get logged. */
  private subscriptionIdOf(event: Stripe.Event): string | null {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        return event.data.object.mode === "subscription" ? idOf(event.data.object.subscription) : null;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        return event.data.object.id;
      case "invoice.paid":
      case "invoice.payment_failed":
        return idOf(event.data.object.parent?.subscription_details?.subscription);
      case "charge.dispute.created":
      case "charge.refunded":
      case "radar.early_fraud_warning.created":
        // Money at risk or returned: someone has to look at it in the Stripe
        // Dashboard. Access follows the subscription, which Stripe updates if
        // it is canceled because of it.
        this.logger.warn(`${event.type} (${event.data.object.id}): verifique no painel da Stripe.`);
        return null;
      default:
        return null;
    }
  }

  async cancel(subscription: Subscription): Promise<void> {
    if (!subscription.providerCustomerId) return;
    // Deleting the customer cancels its subscriptions at once and removes the
    // card and contact details Stripe kept for us (LGPD). Payment records stay
    // with Stripe, as the law requires.
    try {
      await this.stripe.customers.del(subscription.providerCustomerId);
    } catch (error) {
      if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing") return;
      throw error;
    }
  }
}
