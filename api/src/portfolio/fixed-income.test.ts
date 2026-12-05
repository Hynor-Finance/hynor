import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { MONEY, parseFixed, QTY } from "./decimal.ts";
import {
  canPrice,
  daysBetween,
  incomeTax,
  puOn,
  puSeries,
  taxRateBps,
  titleName,
  unitsFor,
  type Terms,
} from "./fixed-income.ts";
import { addDays, toSeries } from "./performance.ts";

const terms = (partial: Partial<Terms>): Terms => ({
  product: "cdb",
  indexer: "cdi",
  rate: 100,
  start: "2025-01-06",
  maturity: null,
  ...partial,
});

/** PU as reais, from the scale-8 series value. */
const reais = (value: bigint) => Number(value) / 1e8;

/** Daily CDI at `rate` % on the given dates. */
const cdiOn = (dates: string[], rate = "0.05") => toSeries(dates.map((date) => ({ date, value: rate })));

const weekdays = (from: string, count: number) => {
  const out: string[] = [];
  for (let date = from; out.length < count; date = addDays(date, 1)) {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) out.push(date);
  }
  return out;
};

describe("puSeries", () => {
  test("starts at R$ 1.000 on the application date", () => {
    const series = puSeries(terms({}), { cdi: cdiOn(weekdays("2025-01-06", 10)), ipca: null }, "2025-01-06");
    assert.deepEqual(series.dates, ["2025-01-06"]);
    assert.equal(reais(series.values[0]!), 1000);
  });

  test("100% and 110% of CDI compound the daily rate, earning from the application day", () => {
    const cdi = cdiOn(weekdays("2025-01-06", 10));
    // Mon → Thu: Mon, Tue, Wed rates.
    const full = puSeries(terms({}), { cdi, ipca: null }, "2025-01-09");
    assert.ok(Math.abs(reais(full.values.at(-1)!) - 1000 * 1.0005 ** 3) < 1e-6);
    const more = puSeries(terms({ rate: 110 }), { cdi, ipca: null }, "2025-01-09");
    assert.ok(Math.abs(reais(more.values.at(-1)!) - 1000 * 1.00055 ** 3) < 1e-6);
  });

  test("weekends and holidays do not accrue — the CDI series is the calendar", () => {
    // 2025-01-08 (Wed) missing from the series: a holiday.
    const cdi = cdiOn(weekdays("2025-01-06", 10).filter((date) => date !== "2025-01-08"));
    const series = puSeries(terms({}), { cdi, ipca: null }, "2025-01-13");
    const at = (date: string) => reais(series.values[series.dates.indexOf(date)]!);
    assert.equal(at("2025-01-09"), at("2025-01-08")); // the holiday's rate did not count
    assert.equal(at("2025-01-11"), at("2025-01-12")); // Sat = Sun
    assert.equal(at("2025-01-12"), at("2025-01-11"));
    assert.ok(Math.abs(at("2025-01-13") - 1000 * 1.0005 ** 4) < 1e-6); // Mon, Tue, Thu, Fri
  });

  test("past the last published CDI the last rate repeats", () => {
    const cdi = cdiOn(["2025-01-06", "2025-01-07"]);
    const series = puSeries(terms({}), { cdi, ipca: null }, "2025-01-10");
    assert.ok(Math.abs(reais(series.values.at(-1)!) - 1000 * 1.0005 ** 4) < 1e-6);
  });

  test("prefixed: 252 business days at 12% a.a. give exactly 12%", () => {
    const days = weekdays("2025-01-06", 253);
    const series = puSeries(terms({ indexer: "pre", rate: 12 }), { cdi: null, ipca: null }, days.at(-1)!);
    assert.ok(Math.abs(reais(series.values.at(-1)!) - 1120) < 1e-6);
  });

  test("IPCA: a full month of 1% with no spread gives 1%", () => {
    const ipca = toSeries([{ date: "2025-04-01", value: "1" }]);
    const series = puSeries(
      terms({ indexer: "ipca", rate: 0, start: "2025-04-01" }),
      { cdi: null, ipca },
      "2025-05-01",
    );
    assert.ok(Math.abs(reais(series.values.at(-1)!) - 1010) < 1e-6);
  });

  test("stops at maturity", () => {
    const series = puSeries(terms({ indexer: "pre", rate: 10, maturity: "2025-01-10" }), { cdi: null, ipca: null }, "2025-03-01");
    assert.equal(series.dates.at(-1), "2025-01-10");
  });

  test("puOn reads scale 6 and the last day on or before", () => {
    const series = puSeries(terms({ indexer: "pre", rate: 0 }), { cdi: null, ipca: null }, "2025-01-08");
    assert.equal(puOn(series, "2025-02-01"), 1_000_000_000n);
    assert.equal(puOn(series, "2025-01-01"), null);
  });
});

describe("canPrice", () => {
  test("a CDI title without CDI is not priced, a prefixed one always is", () => {
    assert.equal(canPrice(terms({}), { cdi: null, ipca: null }), false);
    assert.equal(canPrice(terms({ indexer: "ipca" }), { cdi: cdiOn(["2025-01-06"]), ipca: null }), false);
    assert.equal(canPrice(terms({ indexer: "pre" }), { cdi: null, ipca: null }), true);
  });
});

describe("income tax", () => {
  test("regressive brackets by days held", () => {
    assert.equal(taxRateBps(180), 2250n);
    assert.equal(taxRateBps(181), 2000n);
    assert.equal(taxRateBps(360), 2000n);
    assert.equal(taxRateBps(361), 1750n);
    assert.equal(taxRateBps(720), 1750n);
    assert.equal(taxRateBps(721), 1500n);
  });

  test("on the gain only, never on a loss, never on LCI/LCA", () => {
    const gain = parseFixed("100.00", MONEY);
    assert.equal(incomeTax("cdb", gain, 400), parseFixed("17.50", MONEY));
    assert.equal(incomeTax("lci", gain, 30), 0n);
    assert.equal(incomeTax("lca", gain, 30), 0n);
    assert.equal(incomeTax("cdb", -gain, 30), 0n);
  });

  test("daysBetween counts calendar days", () => {
    assert.equal(daysBetween("2025-01-01", "2025-12-31"), 364);
  });
});

describe("helpers", () => {
  test("units at R$ 1.000: exact for any cent amount", () => {
    assert.equal(unitsFor(parseFixed("5000.00", MONEY)), parseFixed("5", QTY));
    assert.equal(unitsFor(parseFixed("0.01", MONEY)), parseFixed("0.00001", QTY));
    assert.equal(unitsFor(parseFixed("1234.56", MONEY)), parseFixed("1.23456", QTY));
  });

  test("display name", () => {
    assert.equal(titleName("cdb", "Banco Inter", "cdi", 110, "2027-05-10"), "CDB Banco Inter · 110% do CDI · 2027");
    assert.equal(titleName("lci", "Itaú", "pre", 11.5, null), "LCI Itaú · 11,5% a.a.");
    assert.equal(titleName("lca", "BB", "ipca", 6, "2030-01-01"), "LCA BB · IPCA + 6% · 2030");
  });
});
