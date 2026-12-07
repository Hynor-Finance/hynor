/**
 * Who may use the Cloud, from the subscription alone. Pure: the guard, the
 * billing view and the tests share it (`docs/12-cloud.md`, "Assinatura").
 */

import type { Subscription } from "../db/schema.ts";

export type Access = "active" | "grace" | "pending" | "expired";

/**
 * - `active`: paid, inside the period (or activated with no end).
 * - `grace`: past due or canceled, but the paid period has not run out yet.
 * - `pending`: signed up and never paid.
 * - `expired`: the paid period is over.
 *
 * Only `active` and `grace` open the dashboard. None of them deletes data.
 */
export function accessOf(subscription: Pick<Subscription, "status" | "currentPeriodEnd"> | null, now: Date): Access {
  if (!subscription || subscription.status === "pending") return "pending";
  const end = subscription.currentPeriodEnd;
  const inPeriod = end === null ? subscription.status === "active" : end.getTime() > now.getTime();
  if (!inPeriod) return "expired";
  return subscription.status === "active" ? "active" : "grace";
}

export function allows(access: Access): boolean {
  return access === "active" || access === "grace";
}
