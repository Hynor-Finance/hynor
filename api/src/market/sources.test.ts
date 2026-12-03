import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, test } from "node:test";

import {
  exchangeDate,
  fromFloat,
  parseBcbSeries,
  parseCoingeckoChart,
  parseYahooDaily,
  parseB3Dividends,
  b3IsinMatches,
  dividendSource,
  parseYahooSearch,
  rankSuggestions,
  pickCoingeckoId,
  quoteCandidate,
  SourceError,
} from "./sources.ts";

/** Real responses, captured and trimmed — the formats are what the sources send. */
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

describe("Yahoo", () => {
  test("daily closes come back un-adjusted for splits — Apple 4:1, 2020", () => {
    const series = parseYahooDaily(fixture("yahoo-aapl-split"));
    assert.equal(series.currency, "USD");
    assert.deepEqual(series.splits, [{ date: "2020-08-31", from: 1, to: 4 }]);
    const close = Object.fromEntries(series.points.map((point) => [point.date, point.value]));
    // Yahoo says 124,8075; Apple actually traded at 499,23 that Friday.
    assert.equal(close["2020-08-28"], "499.23000000");
    // From the split day on, nothing to undo.
    assert.equal(close["2020-08-31"], "129.04000000");
  });

  test("dates are the exchange's calendar day, not UTC", () => {
    const series = parseYahooDaily(fixture("yahoo-petr4-daily"));
    assert.equal(series.currency, "BRL");
    assert.deepEqual(series.points.map((point) => point.date), ["2025-01-02", "2025-01-03", "2025-01-06", "2025-01-07"]);
    // 36.77000045776367 on the wire: float noise, rounded at the source's precision.
    assert.equal(series.points[0]!.value, "36.77000000");
    // 21:30 in São Paulo is the same day there and the next one in UTC.
    assert.equal(exchangeDate(Date.UTC(2025, 0, 3, 0, 30) / 1000, -10800), "2025-01-02");
  });

  test("an unknown symbol is a not-found error, not a crash", () => {
    assert.throws(
      () => parseYahooDaily(fixture("yahoo-not-found")),
      (error: unknown) => error instanceof SourceError && error.notFound,
    );
    assert.throws(() => parseYahooDaily({}), SourceError);
  });

  test("gaps and junk floats are skipped", () => {
    assert.equal(fromFloat(null), null);
    assert.equal(fromFloat(Number.NaN), null);
    assert.equal(fromFloat(0), null);
    assert.equal(fromFloat(0.1 + 0.2), "0.30000000");
    assert.equal(fromFloat(41.83000183105469, 2), "41.83000000");
  });
});

describe("Banco Central and CoinGecko", () => {
  test("SGS rows become ISO dates at scale 8", () => {
    const points = parseBcbSeries(fixture("bcb-cdi"));
    assert.equal(points.length, 7);
    assert.deepEqual(points[0], { date: "2025-01-02", value: "0.04551300" });
    assert.throws(() => parseBcbSeries({ error: "x" }), SourceError);
  });

  test("ticker → coin: exact symbol, best market cap", () => {
    assert.equal(pickCoingeckoId(fixture("coingecko-search-sol"), "SOL"), "solana");
    assert.equal(pickCoingeckoId(fixture("coingecko-search-sol"), "NOPE"), null);
  });

  test("market_chart: one daily point per UTC day, the last one wins", () => {
    const { daily, intraday } = parseCoingeckoChart({
      prices: [
        [Date.UTC(2025, 0, 1), 500000.123456789],
        [Date.UTC(2025, 0, 2), 510000],
        [Date.UTC(2025, 0, 2, 15), 512345.6],
      ],
    });
    assert.equal(intraday.length, 3);
    assert.deepEqual(daily, [
      { date: "2025-01-01", value: "500000.12345679" },
      { date: "2025-01-02", value: "512345.60000000" },
    ]);
  });
});

test("which source quotes which asset", () => {
  const cases: [string, Parameters<typeof quoteCandidate>[1], string | null][] = [
    ["PETR4", "stocks", "yahoo:PETR4.SA"],
    ["MXRF11", "reit", "yahoo:MXRF11.SA"],
    ["BOVA11", "etf", "yahoo:BOVA11.SA"],
    ["AAPL34", "bdr", "yahoo:AAPL34.SA"],
    ["QQQ", "etf", "yahoo:QQQ"],
    ["BRK-B", "stocks-us", "yahoo:BRK-B"],
    ["TESOURO SELIC 2029", "treasury", null],
    ["CDB XP 2027", "fixed", null],
    ["PETR4", "funds", null],
  ];
  for (const [symbol, assetClass, key] of cases) {
    const candidate = quoteCandidate(symbol, assetClass);
    assert.equal(candidate?.provider === "yahoo" ? candidate.key : null, key, `${symbol} (${assetClass})`);
  }
  assert.deepEqual(quoteCandidate("BTC", "crypto"), { provider: "coingecko", symbol: "BTC" });
});

describe("parseYahooSearch", () => {
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/yahoo-search.json", import.meta.url), "utf8")) as {
    query: string;
    quotes: unknown[];
  }[];
  const search = (query: string) => parseYahooSearch({ quotes: fixture.find((item) => item.query === query)!.quotes });

  it("B3: tira o .SA e descarta as variantes F e Q", () => {
    assert.deepEqual(
      search("ITSA").map((item) => [item.symbol, item.assetClass, item.market]),
      [
        ["ITSA4", "stocks", "B3"],
        ["ITSA3", "stocks", "B3"],
      ],
    );
    assert.equal(search("ITSA")[0]!.name, "Itaúsa S.A.");
  });

  it("o nome decide o que é um …11: FII, ETF ou unit", () => {
    assert.equal(search("MXRF")[0]!.assetClass, "reit");
    assert.equal(search("BOVA11")[0]!.assetClass, "etf");
    assert.equal(search("TAEE11")[0]!.assetClass, "stocks");
    assert.equal(search("AAPL34")[0]!.assetClass, "bdr");
  });

  it("EUA: ações e ETFs; fora outras bolsas, futuros e fundos", () => {
    const voo = search("VOO");
    assert.ok(voo.every((item) => item.market === "EUA" && item.assetClass === "etf"));
    assert.ok(!voo.some((item) => item.symbol.includes(".")));
    assert.deepEqual(search("MXRF").map((item) => item.symbol), ["MXRF11"]);
  });

  it("cripto cotada em dólar vira o ticker puro", () => {
    const btc = search("BTC");
    assert.deepEqual(btc[0], { symbol: "BTC", name: "Bitcoin", assetClass: "crypto", market: "Cripto" });
    assert.ok(!btc.some((item) => item.symbol.includes("=") || item.symbol.endsWith("-EUR")));
  });

  it("ordena para quem investe no Brasil: ticker exato, B3, cripto, EUA", () => {
    const petrobras = rankSuggestions("petrobras", search("petrobras")).map((item) => item.symbol);
    assert.deepEqual(petrobras.slice(0, 2), ["PETR4", "PETR3"]);
    assert.equal(rankSuggestions("BTC", search("BTC"))[0]!.symbol, "BTC");
    assert.equal(rankSuggestions("VOO", search("VOO"))[0]!.symbol, "VOO");
  });

  it("busca pelo nome acha os tickers da B3", () => {
    const symbols = search("petrobras").map((item) => item.symbol);
    assert.ok(symbols.includes("PETR4") && symbols.includes("PETR3"));
  });
});

describe("proventos", () => {
  it("B3, empresa: tipo, data-com, pagamento e valor em ponto fixo", () => {
    const events = parseB3Dividends(fixture("b3-company-itsa"));
    const jcp = events.find((event) => event.isin === "BRITSAACNPR7" && event.exDate === "2026-11-30")!;
    assert.deepEqual(jcp, {
      isin: "BRITSAACNPR7",
      exDate: "2026-11-30",
      payDate: "2027-01-04",
      value: "0.02424250",
      kind: "jcp",
      relatedTo: "4º Trimestre/2026",
    });
  });

  it("B3, fundo: rendimento, com recibos de subscrição na mesma lista", () => {
    const events = parseB3Dividends(fixture("b3-fund-hglg"));
    assert.ok(events.every((event) => event.kind === "rendimento"));
    const quota = events.filter((event) => b3IsinMatches("HGLG11", event.isin));
    assert.ok(quota.length > 0 && quota.length < events.length, "os recibos (R26M17) ficam de fora");
    assert.ok(quota.every((event) => event.isin === "BRHGLGCTF004"));
  });

  it("resposta embrulhada em string também é lida", () => {
    const raw = JSON.stringify(JSON.stringify(fixture("b3-company-itsa")));
    assert.equal(parseB3Dividends(JSON.parse(raw)).length, parseB3Dividends(fixture("b3-company-itsa")).length);
  });

  it("o ISIN separa ON, PN, units, cotas e BDRs", () => {
    assert.equal(b3IsinMatches("ITSA4", "BRITSAACNPR7"), true);
    assert.equal(b3IsinMatches("ITSA3", "BRITSAACNPR7"), false);
    assert.equal(b3IsinMatches("ITSA3", "BRITSAACNOR0"), true);
    assert.equal(b3IsinMatches("TAEE11", "BRTAEECDAM10"), true);
    assert.equal(b3IsinMatches("TAEE11", "BRTAEEACNOR3"), false);
    assert.equal(b3IsinMatches("MXRF11", "BRMXRFCTF008"), true);
    assert.equal(b3IsinMatches("AAPL34", "BRAAPLBDR004"), true);
    assert.equal(b3IsinMatches("PETR4", "BRITSAACNPR7"), false);
  });

  it("Yahoo: dividendo desfeito do ajuste de desdobramento", () => {
    const series = parseYahooDaily(fixture("yahoo-aapl-dividends"));
    assert.deepEqual(
      series.dividends.map((event) => [event.exDate, event.value]),
      [
        ["2020-05-08", "0.82000000"],
        ["2020-08-07", "0.82000000"],
      ],
    );
  });

  it("de onde vem o provento de cada ativo", () => {
    assert.deepEqual(dividendSource("ITSA4", "stocks"), { provider: "b3-company", key: "b3-company:ITSA", code: "ITSA" });
    assert.deepEqual(dividendSource("MXRF11", "reit"), { provider: "b3-fund", key: "b3-fund:MXRF", code: "MXRF" });
    assert.deepEqual(dividendSource("AAPL", "stocks-us"), { provider: "yahoo", key: "yahoo:AAPL" });
    assert.equal(dividendSource("BTC", "crypto"), null);
    assert.equal(dividendSource("TESOURO SELIC 2029", "treasury"), null);
  });
});
