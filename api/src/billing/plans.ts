/**
 * Hynor Personal: what can be bought and what each purchase opens.
 *
 * Three offers — Finanças, Investimentos or both (Conjunto) — each monthly or
 * yearly. One subscription per account: switching offer is a plan change in
 * the provider's portal, never a second subscription.
 *
 * Amounts are strings, never floats. Launch prices, decided on 2026-12-19;
 * the Stripe setup CLI reads them from here. Changing one here and running
 * the CLI creates a new price that takes over the lookup key.
 */

export const MODULES = ["financas", "investimentos"] as const;
export type Module = (typeof MODULES)[number];

export const OFFERS = ["financas", "investimentos", "personal"] as const;
export type Offer = (typeof OFFERS)[number];

export const SUBSCRIPTION_PLANS = [
  "financas-monthly",
  "financas-yearly",
  "investimentos-monthly",
  "investimentos-yearly",
  "personal-monthly",
  "personal-yearly",
] as const;
export type Plan = (typeof SUBSCRIPTION_PLANS)[number];

/** The plan a new account starts on (pending, unpaid) and the CLI's default. */
export const DEFAULT_PLAN: Plan = "personal-monthly";

export const OFFER_INFO: Record<Offer, { label: string; modules: readonly Module[]; description: string }> = {
  financas: {
    label: "Finanças",
    modules: ["financas"],
    description: "Contas, cartões, agenda, fluxo de caixa e fechamento do mês.",
  },
  investimentos: {
    label: "Investimentos",
    modules: ["investimentos"],
    description: "Carteira, proventos, metas, imposto de renda e terminal.",
  },
  personal: {
    label: "Conjunto",
    modules: ["financas", "investimentos"],
    description: "Finanças e Investimentos, com o vínculo entre o caixa e as metas de aporte.",
  },
};

type PlanInfo = { offer: Offer; label: string; amount: string; interval: "month" | "year"; months: number };

// Yearly ≈ ten months' price for twelve.
export const PLANS: Record<Plan, PlanInfo> = {
  "financas-monthly": { offer: "financas", label: "Finanças mensal", amount: "14.90", interval: "month", months: 1 },
  "financas-yearly": { offer: "financas", label: "Finanças anual", amount: "149.00", interval: "year", months: 12 },
  "investimentos-monthly": { offer: "investimentos", label: "Investimentos mensal", amount: "14.90", interval: "month", months: 1 },
  "investimentos-yearly": { offer: "investimentos", label: "Investimentos anual", amount: "149.00", interval: "year", months: 12 },
  "personal-monthly": { offer: "personal", label: "Conjunto mensal", amount: "24.90", interval: "month", months: 1 },
  "personal-yearly": { offer: "personal", label: "Conjunto anual", amount: "249.00", interval: "year", months: 12 },
};

export function isPlan(value: string): value is Plan {
  return (SUBSCRIPTION_PLANS as readonly string[]).includes(value);
}

/** The modules a plan opens. Pure, for the guard, the billing view and the tests. */
export function modulesOf(plan: Plan): readonly Module[] {
  return OFFER_INFO[PLANS[plan].offer].modules;
}

export function planFor(offer: Offer, interval: "month" | "year"): Plan {
  return `${offer}-${interval === "year" ? "yearly" : "monthly"}`;
}
