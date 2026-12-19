/** Goals, the emergency reserve and debts: progress and simulations. Pure. */

import { addMonths, monthsBetween, monthStart, type Day } from "./dates.ts";
import { cents, divRound, rate, type Cents } from "./money.ts";

export type GoalProgress = {
  saved: Cents;
  target: Cents | null;
  remaining: Cents | null;
  percent: number | null;
  /** Monthly amount needed to reach the target by its date. */
  requiredMonthly: Cents | null;
  /** At the current pace (planned contribution, or the last 3 months' average). */
  estimatedDate: Day | null;
  pace: Cents;
};

export function goalProgress(input: {
  target: Cents | null;
  targetDate: Day | null;
  monthlyContribution: Cents | null;
  contributions: { date: Day; amount: string }[];
  today: Day;
}): GoalProgress {
  const saved = input.contributions.reduce((acc, c) => acc + cents(c.amount), 0n);
  const start = addMonths(monthStart(input.today), -3);
  const recent = input.contributions.filter((c) => c.date >= start && c.date < monthStart(input.today));
  const average = divRound(recent.reduce((acc, c) => acc + cents(c.amount), 0n), 3n);
  const pace = input.monthlyContribution && input.monthlyContribution > 0n ? input.monthlyContribution : average;

  // No target yet (a reserve with no expense history): nothing to measure against.
  if (input.target === null || input.target === 0n) {
    return { saved, target: input.target, remaining: null, percent: null, requiredMonthly: null, estimatedDate: null, pace };
  }
  const remaining = input.target > saved ? input.target - saved : 0n;
  let requiredMonthly: Cents | null = null;
  if (input.targetDate && remaining > 0n) {
    const months = Math.max(1, monthsBetween(input.today, input.targetDate));
    requiredMonthly = divRound(remaining, BigInt(months));
  }
  let estimatedDate: Day | null = null;
  if (remaining === 0n) estimatedDate = input.today;
  else if (pace > 0n) {
    const months = Number((remaining + pace - 1n) / pace);
    if (months <= 1_200) estimatedDate = addMonths(input.today, months);
  }
  return {
    saved,
    target: input.target,
    remaining,
    percent: rate(saved > input.target ? input.target : saved, input.target),
    requiredMonthly,
    estimatedDate,
    pace,
  };
}

// --------------------------------------------------------------------- debts

/** Rate as percent with 4 decimals (1.99 → 19_900n), the `numeric(9,4)` column. */
function rateUnits(monthlyRate: string | null): bigint {
  if (!monthlyRate) return 0n;
  const [whole = "0", fraction = ""] = monthlyRate.split(".");
  return BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, "0").slice(0, 4));
}

/** Interest of one month on `balance`: balance × rate%/100. */
function interestOf(balance: Cents, units: bigint): Cents {
  return divRound(balance * units, 1_000_000n);
}

export type Amortization = { months: number; totalPaid: Cents; totalInterest: Cents; payable: boolean };

/** Fixed installment until paid off (Price table). `payable: false` when the installment does not cover the interest. */
export function amortize(balance: Cents, installment: Cents, monthlyRate: string | null, cap = 600): Amortization {
  const units = rateUnits(monthlyRate);
  let left = balance;
  let months = 0;
  let paid = 0n;
  while (left > 0n && months < cap) {
    const interest = interestOf(left, units);
    if (installment <= interest) return { months, totalPaid: paid, totalInterest: paid - (balance - left), payable: false };
    const payment = left + interest < installment ? left + interest : installment;
    left = left + interest - payment;
    paid += payment;
    months += 1;
  }
  return { months, totalPaid: paid, totalInterest: paid - balance, payable: left === 0n };
}

/** Installment that pays `balance` in `months` at the monthly rate (Price). */
export function installmentFor(balance: Cents, months: number, monthlyRate: string | null): Cents {
  if (months <= 0) return balance;
  const units = rateUnits(monthlyRate);
  if (units === 0n) return divRound(balance, BigInt(months));
  // Bisection on cents: exact and float-free.
  let low = divRound(balance, BigInt(months));
  let high = balance + interestOf(balance, units) * BigInt(months);
  while (low < high) {
    const mid = (low + high) / 2n;
    const result = amortize(balance, mid, monthlyRate, months + 1);
    if (result.payable && result.months <= months) high = mid;
    else low = mid + 1n;
  }
  return low;
}

export type Prepayment = {
  current: Amortization;
  reduceTerm: Amortization;
  reduceInstallment: { installment: Cents; result: Amortization };
  estimated: boolean;
};

/** What an extra payment of `extra` today does, keeping the installment or keeping the term. */
export function simulatePrepayment(balance: Cents, installment: Cents, monthlyRate: string | null, extra: Cents): Prepayment {
  const current = amortize(balance, installment, monthlyRate);
  const after = balance > extra ? balance - extra : 0n;
  const reduceTerm = amortize(after, installment, monthlyRate);
  const newInstallment = installmentFor(after, current.months, monthlyRate);
  return {
    current,
    reduceTerm: { ...reduceTerm, totalPaid: reduceTerm.totalPaid + extra },
    reduceInstallment: {
      installment: newInstallment,
      result: (() => {
        const r = amortize(after, newInstallment, monthlyRate);
        return { ...r, totalPaid: r.totalPaid + extra };
      })(),
    },
    // Without the contract's rate the schedule is a guess.
    estimated: monthlyRate === null,
  };
}

// ----------------------------------------------------------------- savings

export type SavingsPoint = { month: number; balance: Cents; contributed: Cents; interest: Cents };

/**
 * Accumulation plan (REV05 P02): `initial` plus `monthly` deposits for
 * `months`, interest at `monthlyRate`% compounded monthly on the balance
 * before each deposit. A simulation only — nothing is written.
 */
export function simulateSavings(initial: Cents, monthly: Cents, months: number, monthlyRate: string | null = null) {
  const units = rateUnits(monthlyRate);
  let balance = initial;
  let contributed = initial;
  let interest = 0n;
  const points: SavingsPoint[] = [{ month: 0, balance, contributed, interest }];
  for (let month = 1; month <= months; month += 1) {
    const earned = interestOf(balance, units);
    interest += earned;
    balance += earned + monthly;
    contributed += monthly;
    points.push({ month, balance, contributed, interest });
  }
  return { final: balance, contributed, interest, points };
}
