import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { MONEY, parseFixed, PRICE, QTY } from "../common/decimal.ts";
import { buildGoalProgress, monthsUntil, netFlows } from "./goals.ts";
import type { LedgerEntry } from "./ledger.ts";

let seq = 0;
const entry = (type: "buy" | "sell", date: string, quantity: string, price: string, fees = "0"): LedgerEntry => ({
  id: String(++seq),
  assetId: "a",
  type,
  date,
  quantity: parseFixed(quantity, QTY),
  price: parseFixed(price, PRICE),
  fees: parseFixed(fees, MONEY),
  seq,
});

const reais = (text: string) => parseFixed(text, MONEY);

describe("months until", () => {
  test("counts calendar months, at least one while ahead", () => {
    assert.equal(monthsUntil("2026-12-05", "2027-12-01"), 12);
    assert.equal(monthsUntil("2026-12-05", "2026-12-20"), 1);
    assert.equal(monthsUntil("2026-12-05", "2026-12-05"), 0);
    assert.equal(monthsUntil("2026-12-05", "2025-01-01"), 0);
  });
});

describe("net flows", () => {
  test("buys with costs minus what sales returned, per month", () => {
    const flows = netFlows(
      [
        entry("buy", "2026-11-03", "10", "100", "5"),
        entry("sell", "2026-11-20", "2", "120", "1"),
        entry("buy", "2026-12-01", "1", "50"),
        entry("buy", "2020-01-01", "1", "999"),
      ],
      ["2026-11", "2026-12"],
    );
    // November: 1005 in, 239 back.
    assert.equal(flows.get("2026-11"), reais("766.00"));
    assert.equal(flows.get("2026-12"), reais("50.00"));
    assert.equal(flows.size, 2);
  });
});

describe("goal progress", () => {
  const base = { today: "2026-12-05", totalValue: reais("40000.00"), dividendAverage: reais("250.00"), dividendsAvailable: true };

  test("nothing set: every goal null", () => {
    const progress = buildGoalProgress({ passiveIncome: null, wealth: null, monthlyContribution: null }, { ...base, entries: [] });
    assert.deepEqual(progress, { passiveIncome: null, wealth: null, monthlyContribution: null });
  });

  test("passive income against the twelve-month average", () => {
    const progress = buildGoalProgress({ passiveIncome: reais("1000.00"), wealth: null, monthlyContribution: null }, { ...base, entries: [] });
    assert.deepEqual(progress.passiveIncome, { target: "1000.00", current: "250.00", progress: 25, available: true });
  });

  test("wealth: what is missing, spread over the months left, no return counted", () => {
    const progress = buildGoalProgress(
      { passiveIncome: null, wealth: { amount: reais("100000.00"), date: "2027-12-31" }, monthlyContribution: null },
      { ...base, entries: [] },
    );
    assert.deepEqual(progress.wealth, {
      target: "100000.00",
      date: "2027-12-31",
      current: "40000.00",
      missing: "60000.00",
      progress: 40,
      monthsLeft: 12,
      neededPerMonth: "5000.00",
      reached: false,
    });
  });

  test("wealth already reached", () => {
    const progress = buildGoalProgress(
      { passiveIncome: null, wealth: { amount: reais("30000.00"), date: "2027-06-01" }, monthlyContribution: null },
      { ...base, entries: [] },
    );
    assert.equal(progress.wealth!.missing, "0.00");
    assert.equal(progress.wealth!.reached, true);
    assert.equal(progress.wealth!.neededPerMonth, "0.00");
  });

  test("monthly contribution: this month, the average, months that met it", () => {
    const entries = [
      entry("buy", "2026-10-10", "1", "1500"),
      entry("buy", "2026-11-10", "1", "800"),
      entry("buy", "2026-12-02", "1", "600"),
    ];
    const progress = buildGoalProgress({ passiveIncome: null, wealth: null, monthlyContribution: reais("1000.00") }, { ...base, entries });
    const goal = progress.monthlyContribution!;
    assert.equal(goal.thisMonth, "600.00");
    assert.equal(goal.progress, 60);
    assert.equal(goal.average, "241.67");
    assert.equal(goal.monthsMet, 1);
    assert.equal(goal.months.length, 12);
  });

  test("a month of net withdrawals shows as negative, progress floors at zero", () => {
    const entries = [entry("buy", "2026-01-10", "10", "100"), entry("sell", "2026-12-02", "5", "100")];
    const goal = buildGoalProgress({ passiveIncome: null, wealth: null, monthlyContribution: reais("1000.00") }, { ...base, entries })
      .monthlyContribution!;
    assert.equal(goal.thisMonth, "-500.00");
    assert.equal(goal.progress, 0);
  });
});
