import assert from "node:assert/strict";
import { test } from "node:test";

import { buildHighlight, buildSentiment, HIGHLIGHTS, rsi, sma } from "./overview.ts";
import { parseYahooQuote, type Point } from "./sources.ts";

const series = (closes: number[]): Point[] =>
  closes.map((value, index) => ({
    date: new Date(Date.UTC(2025, 0, 1 + index)).toISOString().slice(0, 10),
    value: value.toFixed(8),
  }));

test("highlight: last price against the previous close", () => {
  const ibov = buildHighlight(HIGHLIGHTS[0], { price: "101250.00000000", previousClose: "100000.00000000", date: "2026-12-04" })!;
  assert.equal(ibov.value, 101250);
  assert.equal(ibov.changePercent, 1.25);
  assert.equal(ibov.unit, "points");
  assert.equal(buildHighlight(HIGHLIGHTS[0], { price: "0", previousClose: "1", date: "2026-12-04" }), null);
});

test("yahoo quote: price and previous close from the chart header", () => {
  const quote = parseYahooQuote({
    chart: {
      result: [{ meta: { regularMarketPrice: 3591.300048828125, chartPreviousClose: 3583.26, priceHint: 2, regularMarketTime: 1796419080, gmtoffset: -10800 } }],
    },
  });
  assert.deepEqual(quote, { price: "3591.30000000", previousClose: "3583.26000000", date: "2026-12-04" });
});

test("indicators: moving average and RSI at the extremes", () => {
  assert.equal(sma([1, 2, 3, 4], 2), 3.5);
  assert.equal(sma([1], 2), null);
  assert.equal(rsi(Array.from({ length: 30 }, (_, i) => 100 + i)), 100);
  assert.ok(rsi(Array.from({ length: 30 }, (_, i) => 100 - i))! < 1);
});

test("sentiment: a steady rally reads as euphoria, a slide as fear", () => {
  const up = Array.from({ length: 300 }, (_, i) => 100_000 * 1.002 ** i + (i % 2 ? 150 : -150));
  const down = Array.from({ length: 300 }, (_, i) => 100_000 * 0.998 ** i + (i % 2 ? 150 : -150));
  const usdFlat = series(Array.from({ length: 40 }, () => 5.5));
  const calmVix = series([13]);
  const panicVix = series([34]);

  const bull = buildSentiment({ ibovespa: series(up), usdbrl: usdFlat, vix: calmVix })!;
  const bear = buildSentiment({ ibovespa: series(down), usdbrl: usdFlat, vix: panicVix })!;
  assert.ok(bull.score > 70, `bull ${bull.score}`);
  assert.ok(bear.score < 30, `bear ${bear.score}`);
  assert.equal(bull.readings.length, 6);
  assert.ok(["Otimismo", "Euforia"].includes(bull.label));
  assert.ok(["Medo", "Medo extremo"].includes(bear.label));
});

test("sentiment: missing sources are left out, not guessed", () => {
  const only = buildSentiment({ ibovespa: [], usdbrl: [], vix: series([20]) })!;
  assert.deepEqual(only.readings.map((reading) => reading.key), ["global"]);
  assert.equal(buildSentiment({ ibovespa: [], usdbrl: [], vix: [] }), null);
});
