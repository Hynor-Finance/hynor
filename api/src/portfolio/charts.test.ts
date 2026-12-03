import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildBenchmarks, buildDailyPerformance } from "./charts.ts";
import { toSeries, type Day } from "./performance.ts";

const day = (date: string, value: number, bought = 0, sold = 0): Day => ({
  date,
  value: BigInt(Math.round(value * 100)),
  bought: BigInt(Math.round(bought * 100)),
  sold: BigInt(Math.round(sold * 100)),
});

describe("buildDailyPerformance", () => {
  it("corta o período e marca o meio-dia UTC de cada dia", () => {
    const days = [day("2026-10-01", 100), day("2026-11-10", 110), day("2026-12-01", 120)];
    const series = buildDailyPerformance(days, "1m", "2026-12-02");
    assert.deepEqual(series.points, [
      { at: "2026-11-10T12:00:00.000Z", value: "110.00" },
      { at: "2026-12-01T12:00:00.000Z", value: "120.00" },
    ]);
  });
});

describe("buildBenchmarks", () => {
  const cdi = toSeries([
    { date: "2026-11-30", value: "0.05000000" },
    { date: "2026-12-01", value: "0.05000000" },
  ]);
  const ibovespa = toSeries([
    { date: "2026-11-29", value: "100.00000000" },
    { date: "2026-12-01", value: "97.00000000" },
  ]);

  it("não calcula % do CDI quando o CDI do período é ínfimo", () => {
    const days = [day("2026-11-29", 0, 1000), day("2026-11-30", 1000), day("2026-12-01", 997.5)];
    const result = buildBenchmarks(days, "mtd", "2026-12-01", { cdi, ibovespa });
    assert.equal(result.available, true);
    if (!result.available) return;
    assert.equal(result.portfolio.twr, -0.25);
    assert.equal(result.ibovespa, -3);
    assert.equal(result.percentOfCdi, null);
  });

  it("sem dias no período, indisponível", () => {
    assert.equal(buildBenchmarks([], "12m", "2026-12-01", { cdi, ibovespa }).available, false);
  });
});
