import assert from "node:assert/strict";
import { test } from "node:test";

import { MONEY, PRICE, QTY, parseFixed } from "../common/decimal.ts";
import {
  addDays,
  buildHistory,
  buildPortfolio,
  buildRecentActivity,
  buildTradingActivity,
  buildWallet,
  type AssetRow,
  type EntryRow,
} from "./views.ts";

const ASSETS: AssetRow[] = [
  { id: "a1", symbol: "PETR4", name: "Petrobras PN", assetClass: "stocks" },
  { id: "a2", symbol: "MXRF11", name: "Maxi Renda", assetClass: "reit" },
  { id: "a3", symbol: "BTC", name: "Bitcoin", assetClass: "crypto" },
];

let seq = 0;
function row(assetId: string, type: "buy" | "sell", date: string, quantity: string, price: string, fees = "0"): EntryRow {
  seq += 1;
  return {
    id: `e${seq}`,
    seq,
    assetId,
    type,
    date,
    quantity: parseFixed(quantity, QTY),
    price: parseFixed(price, PRICE),
    fees: parseFixed(fees, MONEY),
    createdAt: new Date(Date.UTC(2025, 0, 1, 0, seq)),
  };
}

const ENTRIES = [
  row("a1", "buy", "2025-01-10", "100", "30", "4.90"),
  row("a2", "buy", "2025-01-15", "1000", "10"),
  row("a1", "sell", "2025-02-10", "50", "36"),
  row("a3", "buy", "2025-03-01", "0.01", "500000"),
  row("a2", "sell", "2025-03-05", "1000", "9.5"),
];

test("wallet: totals reconcile with positions, closed positions leave but keep their result", () => {
  const wallet = buildWallet(ASSETS, ENTRIES);

  assert.deepEqual(wallet.positions.map((position) => position.symbol), ["BTC", "PETR4"]);
  // PETR4: 50 left × 36 = 1800; cost 50 × 30.049 = 1502.45. BTC: 0.01 × 500000 = 5000.
  assert.equal(wallet.totalValue, "6800.00");
  assert.equal(wallet.investedValue, "6502.45");
  assert.equal(wallet.profit, "297.55");
  // PETR4 sale: 1800 − 1502.45 = 297.55; MXRF11 sale: 9500 − 10000 = −500.
  assert.equal(wallet.realizedProfit, "-202.45");
  assert.equal(wallet.cash, null);

  const petr = wallet.positions.find((position) => position.symbol === "PETR4")!;
  assert.equal(petr.averagePrice, "30.049");
  assert.equal(petr.quantity, "50");
  assert.equal(petr.priceDate, "2025-02-10");

  const shares = wallet.positions.reduce((sum, position) => sum + position.share, 0);
  assert.ok(Math.abs(shares - 100) < 0.02);
  assert.deepEqual(wallet.groups.map((group) => group.assetClass), ["stocks", "crypto"]);
});

test("wallet with no entries is empty, not broken", () => {
  const wallet = buildWallet(ASSETS, []);
  assert.equal(wallet.totalValue, "0.00");
  assert.equal(wallet.profitPercent, 0);
  assert.deepEqual(wallet.positions, []);
  assert.deepEqual(buildPortfolio(ASSETS, []).sparkline, []);
});

test("history: newest first, totals with fees on the right side", () => {
  const history = buildHistory(ASSETS, ENTRIES);
  assert.deepEqual(history.transactions.map((transaction) => transaction.date), [
    "2025-03-05",
    "2025-03-01",
    "2025-02-10",
    "2025-01-15",
    "2025-01-10",
  ]);
  assert.equal(history.transactions.at(-1)!.total, "3004.90");
  assert.equal(history.invested, "18004.90");
  assert.equal(history.divested, "11300.00");
  assert.equal(history.fees, "4.90");
});

test("recent activity: operations only, newest trade first, unsigned totals", () => {
  const split: EntryRow = { ...row("a1", "buy", "2025-04-01", "0", "0"), type: "split", splitFrom: 1, splitTo: 2 };
  const recent = buildRecentActivity(ASSETS, [...ENTRIES, split], 2);
  assert.deepEqual(recent.map((item) => [item.symbol, item.type, item.amount, item.date]), [
    ["MXRF11", "sell", "9500.00", "2025-03-05"],
    ["BTC", "buy", "5000.00", "2025-03-01"],
  ]);
  assert.equal(recent[0]!.quantity, "1000");
  assert.equal(recent[0]!.price, "9.50");
  assert.match(recent[0]!.description, /^Venda · Maxi Renda$/);
});

test("heatmap: 53 weeks ending today, counts on the right cell, month labels on column starts", () => {
  const today = "2025-03-05";
  const activity = buildTradingActivity(ENTRIES, today);
  assert.equal(activity.days.length, 371);
  assert.equal(activity.days.at(-1)!.date, "2025-03-05T12:00:00.000Z");
  assert.equal(activity.days[0]!.date.slice(0, 10), addDays(today, -370));

  const cell = (date: string) => activity.days.find((day) => day.date.startsWith(date))!;
  assert.equal(cell("2025-03-05").trades, 1);
  assert.equal(cell("2025-03-05").level, 1);
  assert.equal(cell("2025-03-04").level, 0);
  assert.ok(activity.monthLabels.every((label) => label.column >= 0 && label.column < 53));
});

test("addDays crosses months and leap years", () => {
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addDays("2025-03-01", -1), "2025-02-28");
});
