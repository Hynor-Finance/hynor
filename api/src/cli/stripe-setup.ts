/**
 * Prepares a Stripe account for the Hynor subscriptions. Safe to run again: it finds what
 * already exists and only creates or fixes what is missing.
 *
 *   STRIPE_API_KEY=sk_test_… node dist/cli/stripe-setup.js [--webhook https://app.usehynor.com/api/billing/webhook]
 *
 * Creates one product per offer (Finanças, Investimentos, Conjunto), the monthly and yearly prices in BRL
 * (lookup keys in `billing/stripe.ts`), the Customer Portal configuration, the founder code and,
 * with `--webhook`, the webhook endpoint with exactly the events the API reads.
 *
 * Run it with a key that may write products, prices, portal settings and
 * webhooks — a one-off key, not the one the API runs with (`docs/12-cloud.md`).
 */

import Stripe from "stripe";

import { OFFERS, OFFER_INFO, PLANS, SUBSCRIPTION_PLANS, type Offer, type Plan } from "../billing/plans.ts";
import { FOUNDER_CODE, STRIPE_LOOKUP_KEYS, STRIPE_PORTAL_METADATA, STRIPE_PRODUCT_IDS, STRIPE_WEBHOOK_EVENTS } from "../billing/stripe.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** "12.99" → 1299, without going through a float. */
function cents(amount: string): number {
  const [whole = "0", fraction = ""] = amount.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
}

/** The offer's product (`hynor_financas`…), created or reactivated if needed. */
async function product(stripe: Stripe, offer: Offer): Promise<string> {
  const id = STRIPE_PRODUCT_IDS[offer];
  const { label, description } = OFFER_INFO[offer];
  const name = `Hynor ${label}`;
  try {
    const found = await stripe.products.retrieve(id);
    if (!found.active || found.name !== name) await stripe.products.update(id, { active: true, name, description });
    console.log(`✓ Produto ${id} já existe.`);
  } catch (error) {
    if (!(error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing")) throw error;
    await stripe.products.create({ id, name, description });
    console.log(`+ Produto ${id} criado.`);
  }
  return id;
}

/** One price per plan. Prices never change in place: a new amount is a new price that takes over the lookup key. */
async function price(stripe: Stripe, productId: string, plan: Plan): Promise<string> {
  const { amount, interval, label } = PLANS[plan];
  const lookupKey = STRIPE_LOOKUP_KEYS[plan];
  const { data } = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
  const current = data[0];
  if (
    current?.active &&
    current.unit_amount === cents(amount) &&
    current.currency === "brl" &&
    current.recurring?.interval === interval
  ) {
    console.log(`✓ Preço ${lookupKey} (R$ ${amount}/${interval === "year" ? "ano" : "mês"}) já existe.`);
    return current.id;
  }
  const created = await stripe.prices.create({
    product: productId,
    currency: "brl",
    unit_amount: cents(amount),
    recurring: { interval },
    lookup_key: lookupKey,
    transfer_lookup_key: true,
    nickname: `Hynor ${label}`,
  });
  if (current?.active) await stripe.prices.update(current.id, { active: false });
  console.log(`+ Preço ${lookupKey} criado: R$ ${amount}/${interval === "year" ? "ano" : "mês"}.`);
  return created.id;
}

async function portal(stripe: Stripe, products: { product: string; prices: string[] }[], appUrl: string): Promise<void> {
  const features: Stripe.BillingPortal.ConfigurationCreateParams.Features = {
    customer_update: { enabled: true, allowed_updates: ["email", "name"] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    // Cancelling keeps access until the end of what was paid.
    subscription_cancel: {
      enabled: true,
      mode: "at_period_end",
      cancellation_reason: {
        enabled: true,
        options: ["too_expensive", "missing_features", "switched_service", "unused", "other"],
      },
    },
    subscription_update: {
      enabled: true,
      default_allowed_updates: ["price"],
      // Switching between Finanças, Investimentos and Conjunto is a plan change.
      products,
      proration_behavior: "create_prorations",
    },
  };
  const business_profile = { headline: "Hynor — gerencie a sua assinatura" };
  const default_return_url = `${appUrl}/perfil`;

  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const ours = data.find((config) => config.metadata?.[STRIPE_PORTAL_METADATA.key] === STRIPE_PORTAL_METADATA.value);
  if (ours) {
    await stripe.billingPortal.configurations.update(ours.id, { features, business_profile, default_return_url });
    console.log(`✓ Portal do cliente atualizado (${ours.id}).`);
    return;
  }
  const created = await stripe.billingPortal.configurations.create({
    name: "Hynor",
    features,
    business_profile,
    default_return_url,
    metadata: { [STRIPE_PORTAL_METADATA.key]: STRIPE_PORTAL_METADATA.value },
  });
  console.log(`+ Portal do cliente criado (${created.id}).`);
}

async function webhook(stripe: Stripe, url: string): Promise<void> {
  const enabled_events = [...STRIPE_WEBHOOK_EVENTS];
  const { data } = await stripe.webhookEndpoints.list({ limit: 100 });
  const existing = data.find((endpoint) => endpoint.url === url);
  if (existing) {
    await stripe.webhookEndpoints.update(existing.id, { enabled_events, disabled: false });
    console.log(`✓ Webhook ${url} já existe; eventos conferidos. O segredo (whsec_…) está no painel da Stripe.`);
    if (existing.api_version !== Stripe.API_VERSION) {
      console.warn(
        `! O webhook usa a versão ${existing.api_version ?? "da conta"} da API, e a API do Hynor espera ${Stripe.API_VERSION}.` +
          " Apague o endpoint no painel e rode de novo.",
      );
    }
    return;
  }
  const created = await stripe.webhookEndpoints.create({
    url,
    enabled_events,
    // Payloads in the shape the SDK's types describe, whatever the account default is.
    api_version: Stripe.API_VERSION,
    description: "Hynor",
  });
  console.log(`+ Webhook criado: ${url}`);
  console.log(`\n  STRIPE_WEBHOOK_SECRET=${created.secret}\n`);
  console.log("  Guarde agora: a Stripe só mostra o segredo completo nesta resposta e no painel.");
}

/**
 * The founder offer: 20% off the Conjunto for as long as the subscription
 * lasts, for the first 100 who use the code at checkout.
 */
async function founder(stripe: Stripe): Promise<void> {
  const coupon = "hynor_fundador";
  try {
    await stripe.coupons.retrieve(coupon);
    console.log(`✓ Cupom ${coupon} já existe.`);
  } catch (error) {
    if (!(error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing")) throw error;
    await stripe.coupons.create({
      id: coupon,
      name: "Fundador: 20% para sempre",
      percent_off: 20,
      duration: "forever",
      max_redemptions: 100,
      applies_to: { products: [STRIPE_PRODUCT_IDS.personal] },
    });
    console.log(`+ Cupom ${coupon} criado: 20% para sempre no Conjunto, até 100 usos.`);
  }
  const { data } = await stripe.promotionCodes.list({ code: FOUNDER_CODE, limit: 1 });
  if (data[0]) {
    console.log(`✓ Código ${FOUNDER_CODE} já existe.`);
    return;
  }
  await stripe.promotionCodes.create({ promotion: { type: "coupon", coupon }, code: FOUNDER_CODE });
  console.log(`+ Código ${FOUNDER_CODE} criado.`);
}

async function main() {
  const key = process.env.STRIPE_API_KEY;
  if (!key || !/^(sk|rk)_(test|live)_/.test(key)) fail("Defina STRIPE_API_KEY (sk_test_… ou sk_live_…).");
  const args = process.argv.slice(2);
  const webhookIndex = args.indexOf("--webhook");
  const webhookUrl = webhookIndex >= 0 ? args[webhookIndex + 1] : undefined;
  if (webhookIndex >= 0 && !webhookUrl?.startsWith("https://")) fail("--webhook precisa de um endereço https://");
  const appUrl = process.env.APP_URL ?? (webhookUrl ? new URL(webhookUrl).origin : "http://localhost:3000");

  const stripe = new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: "Hynor setup" } });
  console.log(`Conta Stripe em modo ${key.includes("_live_") ? "PRODUÇÃO" : "teste"}.\n`);

  const products: { product: string; prices: string[] }[] = [];
  for (const offer of OFFERS) {
    const productId = await product(stripe, offer);
    const plans = SUBSCRIPTION_PLANS.filter((plan) => PLANS[plan].offer === offer);
    const prices: string[] = [];
    for (const plan of plans) prices.push(await price(stripe, productId, plan));
    products.push({ product: productId, prices });
  }
  await portal(stripe, products, appUrl);
  await founder(stripe);
  if (webhookUrl) await webhook(stripe, webhookUrl);
  else console.log("\nSem --webhook: em desenvolvimento use `stripe listen --forward-to localhost:3000/api/billing/webhook`.");
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
