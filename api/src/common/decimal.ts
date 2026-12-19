/**
 * Fixed-point decimals on `bigint`, matching the database columns:
 *
 * | Quantity       | numeric(24, 8) | scale 8 |
 * | Unit price     | numeric(18, 6) | scale 6 |
 * | Money          | numeric(18, 2) | scale 2 |
 *
 * Money is never a float (rule 9 in CLAUDE.md). `0.1 + 0.2` is not a rounding
 * curiosity in a ledger: summed over hundreds of entries it moves a cent, and
 * a cent off is a statement that does not reconcile with the broker's.
 */

export const QTY = 8;
export const PRICE = 6;
export const MONEY = 2;

const POW = (scale: number) => 10n ** BigInt(scale);

const DECIMAL = /^(-)?(\d+)(?:\.(\d+))?$/;

/**
 * `"1234.5"` at scale 2 → `123450n`. Refuses more decimals than the scale
 * instead of silently rounding: an input with too much precision is a
 * mistake to surface, not to guess.
 */
export function parseFixed(value: string, scale: number): bigint {
  const match = DECIMAL.exec(value.trim());
  if (!match) throw new RangeError(`"${value}" não é um número decimal.`);
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > scale) throw new RangeError(`"${value}" tem mais de ${scale} casas decimais.`);
  const units = BigInt(whole!) * POW(scale) + BigInt(fraction.padEnd(scale, "0") || "0");
  return sign ? -units : units;
}

/** Exactly `scale` decimals: `123450n` at scale 2 → `"1234.50"`. */
export function formatFixed(units: bigint, scale: number): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const whole = absolute / POW(scale);
  const fraction = (absolute % POW(scale)).toString().padStart(scale, "0");
  return `${negative ? "-" : ""}${whole}${scale > 0 ? `.${fraction}` : ""}`;
}

/** Like `formatFixed`, without trailing zeros: quantities read `"600"`, `"0.02"`. */
export function formatTrimmed(units: bigint, scale: number, minDecimals = 0): string {
  const full = formatFixed(units, scale);
  if (scale === 0) return full;
  const [whole, fraction = ""] = full.split(".");
  let trimmed = fraction.replace(/0+$/, "");
  if (trimmed.length < minDecimals) trimmed = trimmed.padEnd(minDecimals, "0");
  return trimmed ? `${whole}.${trimmed}` : whole!;
}

/** Integer division rounding half away from zero — the rounding of `numeric`. */
export function divRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError("Divisão por zero.");
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const quotient = (n * 2n + d) / (d * 2n);
  return negative ? -quotient : quotient;
}

/** Changes scale with rounding (down-scaling) or exactly (up-scaling). */
export function rescale(units: bigint, from: number, to: number): bigint {
  return to >= from ? units * POW(to - from) : divRound(units, POW(from - to));
}

/** quantity (scale 8) × price (scale 6) → money (scale 2). */
export function amount(quantity: bigint, price: bigint): bigint {
  return divRound(quantity * price, POW(QTY + PRICE - MONEY));
}

/**
 * Ratio as a percentage `number`, for display only (`profitPercent`, `share`).
 * Percentages are not money: a float with two decimals is what the UI shows.
 */
export function percent(part: bigint, whole: bigint): number {
  if (whole === 0n) return 0;
  // Basis points of a percent (×10⁴), then back: keeps two exact decimals.
  return Number(divRound(part * 10_000n, whole)) / 100;
}
