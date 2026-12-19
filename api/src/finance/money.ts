/**
 * Money as `bigint` cents. The database hands `numeric(18,2)` back as strings
 * ("1234.50"); everything in between is integer arithmetic (rule 9).
 */

import { divRound, formatFixed, parseFixed, percent } from "../common/decimal.ts";

export type Cents = bigint;

export function cents(value: string | null | undefined): Cents {
  if (value === null || value === undefined || value === "") return 0n;
  return parseFixed(value, 2);
}

export function decimal(value: Cents): string {
  return formatFixed(value, 2);
}

/** pt-BR without the symbol: 1234567n → "12.345,67". */
export function brl(value: Cents): string {
  const text = decimal(value < 0n ? -value : value);
  const [whole, fraction] = text.split(".");
  return `${value < 0n ? "-" : ""}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction}`;
}

export function sum(values: Iterable<Cents>): Cents {
  let total = 0n;
  for (const value of values) total += value;
  return total;
}

export function min(a: Cents, b: Cents): Cents {
  return a < b ? a : b;
}

export function max(a: Cents, b: Cents): Cents {
  return a > b ? a : b;
}

/**
 * Percentage for display, or `null` when the base is zero or negative — the
 * screen then says why the rate was not computed instead of showing 0%.
 */
export function rate(part: Cents, whole: Cents): number | null {
  if (whole <= 0n) return null;
  return percent(part, whole);
}

/** Splits `total` in `parts`; the remainder cents go to the first part. */
export function split(total: Cents, parts: number): Cents[] {
  const n = BigInt(parts);
  const base = total / n;
  const rest = total - base * n;
  return Array.from({ length: parts }, (_, index) => (index === 0 ? base + rest : base));
}

export { divRound };
