import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatFixed, MONEY, parseFixed, PRICE, QTY } from "../common/decimal.ts";
import type { LedgerEntry } from "./ledger.ts";
import {
  cdiFactorSeries,
  cumulativeTwr,
  dailyValues,
  downsample,
  indexReturnSeries,
  markPrice,
  periodBase,
  periodResult,
  PriceBook,
  toSeries,
  xirr,
  type Day,
} from "./performance.ts";

const close = (value: string) => {
  const [whole, fraction = ""] = value.split(".");
  return `${whole}.${fraction.padEnd(8, "0")}`;
};
const series = (points: [string, string][]) => toSeries(points.map(([date, value]) => ({ date, value: close(value) })));
const money = (units: bigint) => formatFixed(units, MONEY);

let seq = 0;
function trade(type: "buy" | "sell", date: string, quantity: string, price: string, assetId = "A"): LedgerEntry {
  seq += 1;
  return { id: `e${seq}`, seq, assetId, type, date, quantity: parseFixed(quantity, QTY), price: parseFixed(price, PRICE), fees: 0n };
}
const near = (actual: number | null, expected: number, digits = 6) =>
  assert.ok(actual !== null && Math.abs(actual - expected) < 10 ** -digits, `${actual} ≉ ${expected}`);

describe("prices", () => {
  const book = new PriceBook(
    new Map([
      ["A", { points: series([["2025-01-02", "10"], ["2025-01-03", "11"]]), currency: "BRL" }],
      ["US", { points: series([["2025-01-02", "100"]]), currency: "USD" }],
    ]),
    series([["2025-01-02", "5.5"]]),
  );

  test("last close on or before the date; nothing before the first", () => {
    assert.equal(book.on("A", "2025-01-05")!.price, parseFixed("11", PRICE));
    assert.equal(book.on("A", "2025-01-05")!.date, "2025-01-03");
    assert.equal(book.on("A", "2025-01-01"), null);
    assert.equal(book.before("A", "2025-01-05")!.price, parseFixed("10", PRICE));
  });

  test("a dollar quote is converted by that day's PTAX", () => {
    assert.equal(book.on("US", "2025-01-02")!.price, parseFixed("550", PRICE));
    assert.equal(new PriceBook(new Map([["US", { points: series([["2025-01-02", "1"]]), currency: "USD" }]]), null).on("US", "2025-01-02"), null);
  });

  test("a trade more recent than the last close is the better price", () => {
    const holding = { assetId: "A", quantity: 1n, cost: 0n, realized: 0n, costExact: 0n, realizedExact: 0n, lastPrice: parseFixed("12", PRICE), lastPriceDate: "2025-01-04" };
    assert.deepEqual(markPrice(holding, book, "2025-01-04"), { price: parseFixed("12", PRICE), date: "2025-01-04", source: "last-trade" });
    assert.equal(markPrice({ ...holding, lastPriceDate: "2025-01-02" }, book, "2025-01-04").source, "quote");
  });
});

describe("time-weighted return", () => {
  // Price 1,00 → 1,10 → 1,10 → 1,21, with a large purchase on day 3.
  const book = new PriceBook(
    new Map([["A", { points: series([["2025-01-01", "1"], ["2025-01-02", "1.1"], ["2025-01-03", "1.1"], ["2025-01-04", "1.21"]]), currency: "BRL" }]]),
    null,
  );
  const entries = [trade("buy", "2025-01-01", "100", "1"), trade("buy", "2025-01-03", "1000", "1.1")];
  const days = dailyValues(entries, book, "2025-01-04");

  test("daily values and flows", () => {
    assert.deepEqual(
      days.map((day) => [day.date, money(day.value), money(day.bought)]),
      [
        ["2025-01-01", "100.00", "100.00"],
        ["2025-01-02", "110.00", "0.00"],
        ["2025-01-03", "1210.00", "1100.00"],
        ["2025-01-04", "1331.00", "0.00"],
      ],
    );
  });

  test("a large deposit does not change the return: 10% then 10% is 21%", () => {
    const twr = cumulativeTwr(days, 0n);
    near(twr[1]!, 0.1);
    near(twr[2]!, 0.1);
    near(twr[3]!, 0.21);
  });

  test("selling everything closes the day with its real gain, not a division by zero", () => {
    const sale: Day = { date: "2025-01-05", value: 0n, bought: 0n, sold: parseFixed("1400", MONEY) };
    const twr = cumulativeTwr([...days, sale], 0n);
    near(twr.at(-1)!, 1.21 * (1400 / 1331) - 1);
    // Nothing held, nothing bought: the following day earns nothing.
    near(cumulativeTwr([...days, sale, { date: "2025-01-06", value: 0n, bought: 0n, sold: 0n }], 0n).at(-1)!, 1.21 * (1400 / 1331) - 1);
  });
});

describe("XIRR", () => {
  test("Excel's documented example: 37,34%", () => {
    near(
      xirr([
        { date: "2008-01-01", amount: -10000 },
        { date: "2008-03-01", amount: 2750 },
        { date: "2008-10-30", amount: 4250 },
        { date: "2009-02-15", amount: 3250 },
        { date: "2009-04-01", amount: 2750 },
      ]),
      0.373362535,
      7,
    );
  });

  test("losses, and no answer without both signs", () => {
    near(xirr([{ date: "2024-01-01", amount: -1000 }, { date: "2025-01-01", amount: 500 }]), 0.5 ** (365 / 366) - 1);
    assert.equal(xirr([{ date: "2024-01-01", amount: -1000 }]), null);
    assert.equal(xirr([]), null);
  });
});

describe("benchmarks and periods", () => {
  test("CDI compounds day by day, only after the base date", () => {
    const rates = series([["2025-01-01", "1"], ["2025-01-02", "1"], ["2025-01-03", "1"]]);
    const factors = cdiFactorSeries(rates, ["2025-01-01", "2025-01-02", "2025-01-03"]);
    near(factors[0]!, 0);
    near(factors[1]!, 0.01);
    near(factors[2]!, 1.01 ** 2 - 1);
  });

  test("an index return is forward-filled over weekends", () => {
    const ibov = series([["2025-01-03", "100000"], ["2025-01-06", "105000"]]);
    const returns = indexReturnSeries(ibov, ["2025-01-03", "2025-01-04", "2025-01-06"]);
    assert.deepEqual(returns.map((value) => Number(value!.toFixed(6))), [0, 0, 0.05]);
    assert.deepEqual(indexReturnSeries(ibov, ["2025-01-01", "2025-01-03"]), [null, null]);
  });

  test("period bases never go before the first entry", () => {
    assert.equal(periodBase("mtd", "2026-12-02", "2020-01-01"), "2026-11-30");
    assert.equal(periodBase("ytd", "2026-12-02", "2020-01-01"), "2025-12-31");
    assert.equal(periodBase("12m", "2026-12-02", "2020-01-01"), "2025-12-02");
    assert.equal(periodBase("all", "2026-12-02", "2020-01-01"), "2019-12-31");
    assert.equal(periodBase("ytd", "2026-12-02", "2026-06-10"), "2026-06-09");
  });

  test("a full period result lines the wallet up against CDI and Ibovespa", () => {
    const book = new PriceBook(
      new Map([["A", { points: series([["2025-01-01", "10"], ["2025-01-02", "10.5"], ["2025-01-03", "11"]]), currency: "BRL" }]]),
      null,
    );
    const days = dailyValues([trade("buy", "2025-01-01", "10", "10")], book, "2025-01-03");
    const result = periodResult(days, "all", "2025-01-03", {
      cdi: series([["2025-01-02", "0.05"], ["2025-01-03", "0.05"]]),
      ibovespa: series([["2024-12-31", "100"], ["2025-01-03", "102"]]),
    })!;
    assert.equal(result.base, "2024-12-31");
    near(result.twr, 0.1);
    near(result.irr!, 0.1, 4);
    assert.equal(result.irrAnnual, null);
    near(result.cdi, 1.0005 ** 2 - 1);
    near(result.ibovespa!, 0.02);
    assert.equal(result.series.length, 4);
  });

  test("downsampling keeps both ends", () => {
    const items = Array.from({ length: 1000 }, (_, i) => i);
    const kept = downsample(items, 10);
    assert.equal(kept.length, 10);
    assert.equal(kept[0], 0);
    assert.equal(kept.at(-1), 999);
  });
});
