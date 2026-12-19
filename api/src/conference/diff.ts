/**
 * What changed between two closings of the same period. Totals are decimal
 * strings ("1823.51"); the difference is computed in integer cents, never
 * through floats. Pure, for the tests.
 */

import { MONEY, formatFixed, parseFixed } from "../common/decimal.ts";

export type Totals = Record<string, string>;
export type Change = { key: string; before: string | null; after: string | null; delta: string };

export function diffTotals(before: Totals | null, after: Totals): Change[] {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after)])].sort();
  const changes: Change[] = [];
  for (const key of keys) {
    const previous = before?.[key] ?? null;
    const next = after[key] ?? null;
    const a = previous === null ? 0n : parseFixed(previous, MONEY);
    const b = next === null ? 0n : parseFixed(next, MONEY);
    if (a === b && (previous === null) === (next === null)) continue;
    changes.push({ key, before: previous, after: next, delta: formatFixed(b - a, MONEY) });
  }
  return changes;
}
