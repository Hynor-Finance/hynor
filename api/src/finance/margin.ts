/**
 * Margem (rule `margem/1`, REV05 pp. 11–12): what can leave today, to spend or
 * to invest, without the balance going under the protected floor on any day
 * up to the horizon.
 *
 *   margin = max(0, lowest projected balance − floor); below zero, a deficit on the critical day.
 *
 * On top of `project`:
 * - **Late income does not count.** An expected credit whose date has passed
 *   is left out: if the account's statement already covers that day it did
 *   not arrive (`missing`); if not, the statement is behind (`stale`). Either
 *   way the person sees it apart, and may put it back in a scenario.
 * - **Scenarios** leave out chosen events (the 13º) or add hypothetical ones
 *   (an R$ 80 purchase today) without touching any record.
 * Pure, for the tests.
 */

import { RULE_VERSIONS } from "../conference/rules.ts";
import type { Day } from "./dates.ts";
import type { Cents } from "./money.ts";
import { events, project, type CashEvent, type Snapshot } from "./projection.ts";

export type Scenario = {
  /** Event keys (`eventKey`) to leave out. */
  exclude?: readonly string[];
  /** Late income to count anyway (keys of `excluded` items). */
  include?: readonly string[];
  /** Hypothetical movements: a purchase today, a bonus next week. */
  extra?: readonly CashEvent[];
  /** Another floor, to compare. */
  floor?: Cents;
};

export type ExcludedEvent = {
  key: string;
  label: string;
  date: Day;
  cents: Cents;
  /** `scenario`: the person left it out. `missing`: covered day, no credit. `stale`: the statement stops before it. */
  reason: "scenario" | "missing" | "stale";
};

export type Margin = {
  ruleVersion: string;
  today: Day;
  horizon: Day;
  floor: Cents;
  start: Cents;
  end: Cents;
  lowest: { date: Day; balance: Cents };
  /** Free to spend or invest today; never negative. */
  margin: Cents;
  /** How much is missing on the critical day, when the floor is broken. */
  deficit: { amount: Cents; date: Day } | null;
  excluded: ExcludedEvent[];
};

/** Stable identity of an expected movement, across recalculations. */
export function eventKey(event: Pick<CashEvent, "kind" | "refId" | "originalDate">): string {
  return `${event.kind}:${event.refId}:${event.originalDate}`;
}

export function margin(
  snapshot: Snapshot,
  options: { horizon: Day; floor: Cents; isCovered?: (accountId: string, day: Day) => boolean; scenario?: Scenario },
): Margin {
  const scenario = options.scenario ?? {};
  const floor = scenario.floor ?? options.floor;
  const leaveOut = new Set(scenario.exclude ?? []);
  const putBack = new Set(scenario.include ?? []);
  const excluded: ExcludedEvent[] = [];

  const kept: CashEvent[] = [];
  for (const event of events(snapshot, options.horizon)) {
    const key = eventKey(event);
    const describe = (reason: ExcludedEvent["reason"]) =>
      excluded.push({ key, label: event.label, date: event.originalDate, cents: event.cents, reason });
    if (leaveOut.has(key)) {
      describe("scenario");
      continue;
    }
    const late = event.cents > 0n && event.originalDate < snapshot.today;
    if (late && !putBack.has(key)) {
      const covered = event.accountId !== null && (options.isCovered?.(event.accountId, event.originalDate) ?? false);
      describe(covered ? "missing" : "stale");
      continue;
    }
    kept.push(event);
  }

  const projection = project(snapshot, options.horizon, { includeIncome: true, only: kept, extra: [...(scenario.extra ?? [])] });
  const room = projection.lowest.balance - floor;
  return {
    ruleVersion: RULE_VERSIONS.margin,
    today: snapshot.today,
    horizon: options.horizon,
    floor,
    start: projection.start,
    end: projection.end,
    lowest: projection.lowest,
    margin: room > 0n ? room : 0n,
    deficit: room < 0n ? { amount: -room, date: projection.lowest.date } : null,
    excluded,
  };
}
