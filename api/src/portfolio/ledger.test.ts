import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { amount, divRound, formatFixed, formatTrimmed, parseFixed, percent, PRICE, QTY, MONEY } from "../common/decimal.ts";
import { averagePrice, LedgerError, replay, valueOf, valueSeries, type LedgerEntry } from "./ledger.ts";

const q = (value: string) => parseFixed(value, QTY);
const p = (value: string) => parseFixed(value, PRICE);
const m = (value: string) => parseFixed(value, MONEY);
const money = (units: bigint) => formatFixed(units, MONEY);

let seq = 0;
function entry(partial: Partial<LedgerEntry> & Pick<LedgerEntry, "type" | "date">): LedgerEntry {
  seq += 1;
  return {
    id: `e${seq}`,
    assetId: "PETR4",
    quantity: 0n,
    price: 0n,
    fees: 0n,
    seq,
    ...partial,
  };
}
const buy = (date: string, quantity: string, price: string, fees = "0", assetId = "PETR4") =>
  entry({ type: "buy", date, quantity: q(quantity), price: p(price), fees: m(fees), assetId });
const sell = (date: string, quantity: string, price: string, fees = "0", assetId = "PETR4") =>
  entry({ type: "sell", date, quantity: q(quantity), price: p(price), fees: m(fees), assetId });

describe("decimal", () => {
  test("parses and formats without float", () => {
    assert.equal(parseFixed("0.1", MONEY) + parseFixed("0.2", MONEY), parseFixed("0.3", MONEY));
    assert.equal(formatFixed(parseFixed("1234.5", MONEY), MONEY), "1234.50");
    assert.equal(formatFixed(parseFixed("-0.05", MONEY), MONEY), "-0.05");
    assert.equal(formatTrimmed(q("600"), QTY), "600");
    assert.equal(formatTrimmed(q("0.02"), QTY), "0.02");
    assert.equal(formatTrimmed(p("36.8"), PRICE, 2), "36.80");
  });

  test("refuses junk and excess precision instead of guessing", () => {
    for (const bad of ["", "abc", "1,5", "1.2.3", "1e5"]) assert.throws(() => parseFixed(bad, MONEY));
    assert.throws(() => parseFixed("1.234", MONEY), /casas decimais/);
  });

  test("rounds half away from zero, like numeric", () => {
    assert.equal(divRound(5n, 2n), 3n);
    assert.equal(divRound(-5n, 2n), -3n);
    assert.equal(divRound(4n, 3n), 1n);
  });

  test("quantity × price lands on the cent", () => {
    assert.equal(money(amount(q("3"), p("33.333333"))), "100.00");
    assert.equal(money(amount(q("0.02"), p("410000"))), "8200.00");
  });

  test("percent keeps two decimals and survives zero", () => {
    assert.equal(percent(1n, 3n), 33.33);
    assert.equal(percent(5n, 0n), 0);
  });
});

describe("ledger", () => {
  test("purchases accumulate quantity and cost, fees included", () => {
    const holding = replay([buy("2025-01-10", "100", "30", "5"), buy("2025-02-10", "100", "40", "5")]).get("PETR4")!;
    assert.equal(formatTrimmed(holding.quantity, QTY), "200");
    assert.equal(money(holding.cost), "7010.00");
    assert.equal(formatFixed(averagePrice(holding), PRICE), "35.050000");
  });

  test("a sale never changes the average price — the classic portfolio bug", () => {
    const holdings = replay([
      buy("2025-01-10", "100", "30"),
      buy("2025-02-10", "100", "40"),
      sell("2025-03-10", "50", "60"),
    ]);
    const holding = holdings.get("PETR4")!;
    assert.equal(formatFixed(averagePrice(holding), PRICE), "35.000000");
    assert.equal(money(holding.cost), "5250.00");
    // Sold 50 at 60 = 3000, which cost 50 × 35 = 1750.
    assert.equal(money(holding.realized), "1250.00");
  });

  test("a sale whose cost falls on half a cent does not nudge the average either", () => {
    // 7004.90 for 200 → 35.0245. Selling 50 removes 1751.225: rounding that to
    // 1751.23 would leave 35.024467 on the remaining 150.
    const holding = replay([
      buy("2025-01-10", "100", "30", "4.90"),
      buy("2025-02-10", "100", "40"),
      sell("2025-03-10", "50", "60"),
    ]).get("PETR4")!;
    assert.equal(formatFixed(averagePrice(holding), PRICE), "35.024500");
    assert.equal(money(holding.cost), "5253.68");
    assert.equal(money(holding.realized), "1248.78");
  });

  test("sale fees reduce the realized result", () => {
    const holding = replay([buy("2025-01-10", "10", "100"), sell("2025-02-10", "10", "110", "4.90")]).get("PETR4")!;
    assert.equal(money(holding.realized), "95.10");
  });

  test("closing a position leaves no stray cent of cost", () => {
    const holding = replay([
      buy("2025-01-10", "3", "10.01"),
      sell("2025-02-10", "1", "12"),
      sell("2025-02-11", "1", "12"),
      sell("2025-02-12", "1", "12"),
    ]).get("PETR4")!;
    assert.equal(holding.quantity, 0n);
    assert.equal(holding.cost, 0n);
    assert.equal(money(holding.realized), "5.97");
  });

  test("selling more than held is refused, with what was held", () => {
    assert.throws(
      () => replay([buy("2025-01-10", "100", "30"), sell("2025-01-11", "101", "30")]),
      (error: unknown) => error instanceof LedgerError && formatTrimmed(error.held, QTY) === "100",
    );
  });

  test("order is by date, not by insertion — a backdated buy covers a later sale", () => {
    const holding = replay([sell("2025-03-01", "10", "50"), buy("2025-01-01", "10", "40")]).get("PETR4")!;
    assert.equal(holding.quantity, 0n);
    assert.equal(money(holding.realized), "100.00");
  });

  test("same-day day trade recorded sale-first still nets out", () => {
    const holding = replay([sell("2025-05-05", "100", "31"), buy("2025-05-05", "100", "30")]).get("PETR4")!;
    assert.equal(holding.quantity, 0n);
    assert.equal(money(holding.realized), "100.00");
  });

  test("a split multiplies quantity and divides the price, keeping cost and value", () => {
    const holdings = replay([
      buy("2025-01-10", "100", "40"),
      entry({ type: "split", date: "2025-02-01", splitFrom: 1, splitTo: 2 }),
    ]);
    const holding = holdings.get("PETR4")!;
    assert.equal(formatTrimmed(holding.quantity, QTY), "200");
    assert.equal(money(holding.cost), "4000.00");
    assert.equal(formatFixed(averagePrice(holding), PRICE), "20.000000");
    assert.equal(money(valueOf(holding)), "4000.00");
  });

  test("a reverse split rounds the leftover fraction down", () => {
    const holding = replay([
      buy("2025-01-10", "105", "1"),
      entry({ type: "split", date: "2025-02-01", splitFrom: 10, splitTo: 1 }),
    ]).get("PETR4")!;
    assert.equal(formatTrimmed(holding.quantity, QTY), "10.5");
  });

  test("trades on the split date are already post-split", () => {
    const holding = replay([
      buy("2025-01-10", "100", "40"),
      buy("2025-02-01", "10", "20"),
      entry({ type: "split", date: "2025-02-01", splitFrom: 1, splitTo: 2 }),
    ]).get("PETR4")!;
    assert.equal(formatTrimmed(holding.quantity, QTY), "210");
  });

  test("crypto quantities keep 8 decimals", () => {
    const holding = replay([buy("2025-01-10", "0.00012345", "500000", "0", "BTC")]).get("BTC")!;
    assert.equal(formatTrimmed(holding.quantity, QTY), "0.00012345");
    assert.equal(money(holding.cost), "61.73");
  });

  test("the result is deterministic: replaying twice gives the same state", () => {
    const entries = [buy("2025-01-10", "100", "30"), sell("2025-03-10", "40", "33"), buy("2025-02-10", "7", "31.17", "1.11")];
    assert.deepEqual(replay(entries), replay([...entries].reverse()));
  });

  test("value series has one point per trade date, at the last known prices", () => {
    const series = valueSeries([
      buy("2025-01-10", "10", "10"),
      buy("2025-01-10", "10", "10", "0", "VALE3"),
      buy("2025-02-10", "10", "12"),
    ]);
    assert.deepEqual(
      series.map((point) => [point.date, money(point.value)]),
      [
        ["2025-01-10", "200.00"],
        ["2025-02-10", "340.00"],
      ],
    );
  });
});
