import assert from "node:assert/strict";
import { test } from "node:test";

import Stripe from "stripe";

import { eventFromSubscription, PAST_DUE_GRACE_DAYS, planOfPrice, STRIPE_LOOKUP_KEYS, StripeBillingProvider } from "./stripe.ts";

const start = Date.UTC(2026, 11, 1) / 1000;
const end = Date.UTC(2027, 0, 1) / 1000;

function subscription(overrides: Partial<Stripe.Subscription> = {}, interval: "month" | "year" = "month"): Stripe.Subscription {
  return {
    id: "sub_1",
    object: "subscription",
    customer: "cus_1",
    status: "active",
    ended_at: null,
    items: {
      object: "list",
      data: [{ current_period_start: start, current_period_end: end, price: { recurring: { interval } } }],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

test("active pays until the end of the period; a price without our key counts as Conjunto", () => {
  const event = eventFromSubscription(subscription({}, "year"));
  assert.deepEqual(event, {
    providerCustomerId: "cus_1",
    providerSubscriptionId: "sub_1",
    plan: "personal-yearly",
    status: "active",
    currentPeriodEnd: new Date(end * 1000),
  });
  assert.equal(eventFromSubscription(subscription({ status: "trialing" })).status, "active");
});

test("a failed renewal is paid only until the period started, plus grace", () => {
  for (const status of ["past_due", "unpaid", "paused"] as const) {
    const event = eventFromSubscription(subscription({ status }));
    assert.equal(event.status, "past_due");
    assert.equal(event.currentPeriodEnd?.getTime(), (start + PAST_DUE_GRACE_DAYS * 86400) * 1000);
  }
});

test("canceled ends when Stripe ended it", () => {
  const endedAt = Date.UTC(2026, 11, 10) / 1000;
  const event = eventFromSubscription(subscription({ status: "canceled", ended_at: endedAt }));
  assert.equal(event.status, "canceled");
  assert.equal(event.currentPeriodEnd?.getTime(), endedAt * 1000);
});

test("a first payment that never went through stays pending", () => {
  for (const status of ["incomplete", "incomplete_expired"] as const) {
    const event = eventFromSubscription(subscription({ status }));
    assert.equal(event.status, "pending");
    assert.equal(event.currentPeriodEnd, null);
  }
});

test("customer as an expanded object is reduced to its id", () => {
  const event = eventFromSubscription(subscription({ customer: { id: "cus_2" } as Stripe.Customer }));
  assert.equal(event.providerCustomerId, "cus_2");
});

const SECRET = "whsec_test_secret";

function provider(retrieved: Stripe.Subscription[] = []) {
  const client = new Stripe("sk_test_fake");
  (client.subscriptions as unknown as { retrieve: (id: string) => Promise<Stripe.Subscription> }).retrieve = (id) => {
    const found = retrieved.find((item) => item.id === id);
    return found ? Promise.resolve(found) : Promise.reject(new Error(`unexpected ${id}`));
  };
  return {
    client,
    provider: new StripeBillingProvider({ apiKey: "sk_test_fake", webhookSecret: SECRET, appOrigin: "http://localhost:3000" }, client),
  };
}

async function signed(client: Stripe, payload: object, secret = SECRET) {
  const body = JSON.stringify(payload);
  const header = await client.webhooks.generateTestHeaderStringAsync({ payload: body, secret });
  return { body: Buffer.from(body), headers: { "stripe-signature": header } };
}

test("a webhook with a bad or missing signature is refused", async () => {
  const { client, provider: stripe } = provider();
  const forged = await signed(client, { id: "evt_1", type: "customer.subscription.updated", data: { object: { id: "sub_1" } } }, "whsec_other");
  await assert.rejects(stripe.parseWebhook(forged.body, forged.headers), /inválida/);
  await assert.rejects(stripe.parseWebhook(forged.body, {}), /ausente/);
});

test("a subscription event reads the subscription back from Stripe", async () => {
  const { client, provider: stripe } = provider([subscription({ status: "past_due" })]);
  const { body, headers } = await signed(client, {
    id: "evt_2",
    object: "event",
    type: "invoice.payment_failed",
    data: { object: { id: "in_1", object: "invoice", parent: { subscription_details: { subscription: "sub_1" } } } },
  });
  const event = await stripe.parseWebhook(body, headers);
  assert.equal(event?.status, "past_due");
  assert.equal(event?.providerSubscriptionId, "sub_1");
});

test("one-time checkouts and risk alerts change nothing", async () => {
  const { client, provider: stripe } = provider();
  const payment = await signed(client, {
    id: "evt_3",
    type: "checkout.session.completed",
    data: { object: { id: "cs_1", mode: "payment", subscription: null } },
  });
  assert.equal(await stripe.parseWebhook(payment.body, payment.headers), null);
  const dispute = await signed(client, { id: "evt_4", type: "charge.dispute.created", data: { object: { id: "dp_1" } } });
  assert.equal(await stripe.parseWebhook(dispute.body, dispute.headers), null);
});

test("the plan comes from the price's lookup key", () => {
  assert.equal(planOfPrice({ lookup_key: "hynor_financas_monthly", recurring: null }), "financas-monthly");
  assert.equal(planOfPrice({ lookup_key: "hynor_investimentos_yearly", recurring: null }), "investimentos-yearly");
  assert.equal(planOfPrice({ lookup_key: "hynor_personal_monthly", recurring: null }), "personal-monthly");
  assert.equal(STRIPE_LOOKUP_KEYS["personal-yearly"], "hynor_personal_yearly");
});

