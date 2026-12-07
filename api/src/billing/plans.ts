/**
 * Hynor Cloud prices: the dashboard's subscription page reads them from the
 * API, the institutional site repeats them. Strings, never floats.
 */

import type { SUBSCRIPTION_PLANS } from "../db/schema.ts";

export type Plan = (typeof SUBSCRIPTION_PLANS)[number];

export const PLANS: Record<Plan, { label: string; amount: string; interval: "month" | "year"; months: number }> = {
  "cloud-monthly": { label: "Mensal", amount: "12.99", interval: "month", months: 1 },
  // Ten months' price for twelve.
  "cloud-yearly": { label: "Anual", amount: "129.90", interval: "year", months: 12 },
};
