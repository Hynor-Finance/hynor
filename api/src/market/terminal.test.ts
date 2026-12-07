import assert from "node:assert/strict";
import { test } from "node:test";

import type { DividendEvent } from "./sources.ts";
import {
  buildAssetRow,
  buildEconomicCalendar,
  parseYahooSparkHistory,
  periodReturns,
  returnSince,
  buildMovers,
  copomDecisions,
  newYorkToBrasilia,
  parseFomcCalendar,
  parseIcs,
  buildSectors,
  dividendInfo,
  instrumentOf,
  macroSector,
  parseB3Portfolio,
  parseBinanceTickers,
  parseIbgeCalendar,
  parseYahooCandles,
  parseYahooSpark,
  summarize,
  US_REIT_LIST,
  US_STOCK_LIST,
  type Quote,
} from "./terminal.ts";

test("B3 portfolio: weights in Brazilian format, heaviest first, unclassified sector dropped", () => {
  const items = parseB3Portfolio({
    results: [
      {
        segment: "Bens Indls / Máqs e Equips",
        cod: "WEGE3",
        asset: "WEG",
        part: "3,046",
      },
      {
        segment: "Financ e Outros / Intermediários Financeiros",
        cod: "ITUB4 ",
        asset: "ITAUUNIBANCO",
        part: "8,120",
      },
      {
        segment: "N Classificados / N Classificados",
        cod: "AAPL34",
        asset: "APPLE",
        part: "1,000",
      },
      { segment: "x", cod: "LIXO", asset: "?", part: "1,0" },
    ],
  });
  assert.deepEqual(
    items.map((item) => [item.symbol, item.weight, item.sector]),
    [
      ["ITUB4", 8.12, "Financ e Outros / Intermediários Financeiros"],
      ["WEGE3", 3.046, "Bens Indls / Máqs e Equips"],
      ["AAPL34", 1, null],
    ],
  );
  assert.throws(() => parseB3Portfolio({}));
});

test("macro sector: the part before the slash, in plain words", () => {
  assert.equal(macroSector("Cons N Cíclico / Bebidas"), "Consumo não cíclico");
  assert.equal(
    macroSector("Cons N  Básico / Alimentos Processados"),
    "Consumo não cíclico",
  );
  assert.equal(
    macroSector("Petróleo, Gás e Biocombustíveis / Expl"),
    "Petróleo e gás",
  );
  assert.equal(macroSector("Consumo Cíclico / Comércio"), "Consumo cíclico");
  assert.equal(macroSector("Tec.Informação / Programas"), "Tecnologia");
  assert.equal(macroSector("Algo Novo / Sub"), "Algo Novo");
});

test("instrument: B3 on Yahoo with .SA, Binance for BRL pairs, Yahoo BRL for other coins, indexes by name", () => {
  assert.deepEqual(instrumentOf("PETR4", "stocks"), {
    kind: "yahoo",
    remoteId: "PETR4.SA",
  });
  assert.deepEqual(instrumentOf("AAPL", "stocks-us"), {
    kind: "yahoo",
    remoteId: "AAPL",
  });
  assert.deepEqual(instrumentOf("BTC", "crypto"), {
    kind: "binance",
    pair: "BTCBRL",
  });
  assert.deepEqual(instrumentOf("ARB", "crypto"), {
    kind: "yahoo",
    remoteId: "ARB-BRL",
  });
  assert.deepEqual(instrumentOf("S&P 500", "index"), {
    kind: "yahoo",
    remoteId: "^GSPC",
  });
  assert.equal(instrumentOf("NADA", "index"), null);
});

test("spark: change against the previous close, names cleaned, broken rows skipped", () => {
  const quotes = parseYahooSpark(
    {
      spark: {
        result: [
          {
            symbol: "VALE3.SA",
            response: [
              {
                meta: {
                  regularMarketPrice: 58.4,
                  chartPreviousClose: 57.75,
                  shortName: "VALE        ON      NM",
                },
              },
            ],
          },
          { symbol: "OI.SA", response: [{ meta: { regularMarketPrice: 1 } }] },
        ],
      },
    },
    (id) => id.replace(".SA", ""),
  );
  assert.equal(quotes.length, 1);
  assert.equal(quotes[0]!.symbol, "VALE3");
  assert.equal(quotes[0]!.name, "VALE");
  assert.equal(quotes[0]!.changePercent, 1.13);
  assert.equal(quotes[0]!.price, "58.40000000");
});

test("binance: change against the 24 h open, traded value in reais", () => {
  const [btc] = parseBinanceTickers([
    {
      symbol: "BTCBRL",
      lastPrice: "268479.00",
      openPrice: "277860.00",
      quoteVolume: "1234567.891",
    },
  ]);
  assert.equal(btc!.symbol, "BTC");
  assert.equal(btc!.name, "Bitcoin");
  assert.equal(btc!.changePercent, -3.38);
  assert.equal(btc!.volume, "1234567.89000000");
});

test("summary: session from the last candle, previous close from the one before, 52 weeks from the year", () => {
  const day = 86_400_000;
  const start = Date.UTC(2026, 0, 2, 13);
  const json = {
    chart: {
      result: [
        {
          meta: {
            regularMarketPrice: 41.78,
            longName: "Petrobras",
            currency: "BRL",
            gmtoffset: -10800,
          },
          timestamp: [
            start / 1000,
            (start + day) / 1000,
            (start + 2 * day) / 1000,
          ],
          indicators: {
            quote: [
              {
                open: [30, 41, 41.18],
                high: [59.79, 42, 41.84],
                low: [29, 40, 41.12],
                close: [31, 41.39, 41.78],
                volume: [1, 2, 1000],
              },
            ],
          },
        },
      ],
    },
  };
  const summary = summarize("PETR4", parseYahooCandles(json, "PETR4"))!;
  assert.equal(summary.name, "Petrobras");
  assert.equal(summary.price, "41.78000000");
  assert.equal(summary.previousClose, "41.39000000");
  assert.equal(summary.changePercent, 0.94);
  assert.equal(summary.open, "41.18000000");
  assert.deepEqual(summary.week52, { low: "29.00000000", high: "59.79000000" });
  assert.equal(summary.turnover, "41780.00000000");
  assert.equal(summary.date, "2026-01-04");
});

test("dividends: trailing yield over 12 months, last one, announced ones still to be paid", () => {
  const event = (
    exDate: string,
    payDate: string | null,
    value: string,
  ): DividendEvent => ({
    isin: "BRPETRACNPR6",
    exDate,
    payDate,
    value,
    kind: "dividendo",
    relatedTo: "",
  });
  const info = dividendInfo(
    [
      event("2025-11-01", "2025-12-01", "5.00000000"),
      event("2026-03-01", "2026-04-01", "1.00000000"),
      event("2026-12-01", "2026-12-19", "1.08000000"),
      event("2027-01-10", null, "0.50000000"),
    ],
    41.8,
    "2026-12-07",
  );
  assert.equal(info.yield12m, 4.98);
  assert.equal(info.last?.exDate, "2026-12-01");
  assert.deepEqual(
    info.history.map((item) => item.exDate),
    ["2026-12-01", "2026-03-01", "2025-11-01"],
  );
  assert.deepEqual(
    info.upcoming.map((item) => item.exDate),
    ["2026-12-01", "2027-01-10"],
  );
});

test("movers and sectors", () => {
  const quote = (symbol: string, changePercent: number): Quote => ({
    symbol,
    name: symbol,
    price: "1",
    changePercent,
    currency: "BRL",
    volume: null,
  });
  const quotes = [
    quote("A", 2),
    quote("B", -1),
    quote("C", 0),
    quote("D", 5),
    quote("E", -3),
  ];
  const movers = buildMovers(quotes, 2);
  assert.deepEqual(
    movers.gainers.map((item) => item.symbol),
    ["D", "A"],
  );
  assert.deepEqual(
    movers.losers.map((item) => item.symbol),
    ["E", "B"],
  );

  const sectors = buildSectors(
    [
      { symbol: "A", name: "A", sector: "Financ e Outros / Bancos", weight: 3 },
      {
        symbol: "B",
        name: "B",
        sector: "Financ e Outros / Seguros",
        weight: 1,
      },
      {
        symbol: "D",
        name: "D",
        sector: "Petróleo, Gás e Biocombustíveis / Expl",
        weight: 2,
      },
      { symbol: "Z", name: "Z", sector: "Saúde / X", weight: 9 },
    ],
    quotes,
  );
  assert.deepEqual(sectors, [
    { sector: "Financeiro", changePercent: 1.25, weight: 4, count: 2 },
    { sector: "Petróleo e gás", changePercent: 5, weight: 2, count: 1 },
  ]);
});

test("IBGE calendar: only market-moving releases, ISO dates, soonest first, no duplicates", () => {
  const events = parseIbgeCalendar({
    items: [
      {
        data_divulgacao: "12/01/2027 09:00:00",
        produto_id: 9256,
        nome_produto: "IPCA",
      },
      {
        data_divulgacao: "23/12/2026 09:00:00",
        produto_id: 9260,
        nome_produto: "IPCA-15",
      },
      {
        data_divulgacao: "23/12/2026 09:00:00",
        produto_id: 9260,
        nome_produto: "IPCA-15",
      },
      {
        data_divulgacao: "15/12/2026 10:00:00",
        produto_id: 19111,
        nome_produto: "Abate de animais",
      },
      {
        data_divulgacao: "02/03/2027 09:00:00",
        produto_id: 1,
        nome_produto: "Sistema de Contas Nacionais Trimestrais",
      },
    ],
  });
  assert.deepEqual(
    events.map((event) => [event.date, event.label]),
    [
      ["2026-12-23", "IPCA-15"],
      ["2027-01-12", "IPCA"],
      ["2027-03-02", "PIB"],
    ],
  );
});

test("IBGE calendar: time comes in UTC and is shown in Brasília, with the reference month", () => {
  const [event] = parseIbgeCalendar({
    items: [
      {
        data_divulgacao: "11/12/2026 12:00:00",
        produto_id: 9256,
        nome_produto: "IPCA",
        ano_referencia_inicio: 2026,
        mes_referencia_inicio: 11,
      },
    ],
  });
  assert.equal(event!.time, "09:00");
  assert.deepEqual(event!.reference, { year: 2026, month: 11 });
});

test("iCalendar: folded lines, Brasília times, midnight as all day", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "DTSTART;TZID=America/Sao_Paulo:20261215T080000",
    "SUMMARY:Ata da Reunião",
    "  do Copom",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;TZID=America/Sao_Paulo:20261209T000000",
    "SUMMARY:Reunião do Copom",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  assert.deepEqual(parseIcs(ics), [
    { date: "2026-12-09", time: null, summary: "Reunião do Copom" },
    { date: "2026-12-15", time: "08:00", summary: "Ata da Reunião do Copom" },
  ]);
  assert.throws(() => parseIcs("<html>"));
});

test("Copom: two-day meetings, decision on the second, numbered within the year", () => {
  const day = (date: string) => ({
    date,
    time: null,
    summary: "Reunião do Copom",
  });
  assert.deepEqual(
    copomDecisions([
      day("2026-12-08"),
      day("2026-12-09"),
      day("2026-11-03"),
      day("2026-11-04"),
      day("2027-01-26"),
      day("2027-01-27"),
    ]),
    [
      { date: "2026-11-04", code: "R1/2026" },
      { date: "2026-12-09", code: "R2/2026" },
      { date: "2027-01-27", code: "R1/2027" },
    ],
  );
});

test("FOMC page: last day of each meeting, projections flagged, months across a turn", () => {
  const html = `
    <h4><a id="1">2026 FOMC Meetings</a></h4>
    <div class="fomc-meeting__month col-xs-5"><strong>December</strong></div>
    <div class="fomc-meeting__date col-xs-4">8-9*</div>
    <div class="fomc-meeting__month col-xs-5"><strong>Apr/May</strong></div>
    <div class="fomc-meeting__date col-xs-4">30-1</div>
    <h4><a id="2">2027 FOMC Meetings</a></h4>
    <div class="fomc-meeting__month col-xs-5"><strong>January</strong></div>
    <div class="fomc-meeting__date col-xs-4">26-27</div>`;
  assert.deepEqual(parseFomcCalendar(html.replace("Apr/May", "April/May")), [
    { date: "2026-05-01", projections: false },
    { date: "2026-12-09", projections: true },
    { date: "2027-01-27", projections: false },
  ]);
});

test("New York to Brasília: 2 p.m. is 4 p.m. in the northern winter, 3 p.m. in summer", () => {
  assert.equal(newYorkToBrasilia("2026-12-09", "14:00"), "16:00");
  assert.equal(newYorkToBrasilia("2026-07-29", "14:00"), "15:00");
});

test("economic calendar: previous only on the next release, Focus forecast by reference month and meeting", () => {
  const ipca = (date: string, month: number) => ({
    date,
    time: "09:00",
    label: "IPCA",
    detail: "Inflação",
    reference: { year: 2026, month },
  });
  const events = buildEconomicCalendar(
    {
      ibge: [ipca("2026-12-11", 11), ipca("2027-01-12", 12)],
      copom: [{ date: "2026-12-09", code: "R8/2026" }],
      copomMinutes: [],
      ibcBr: [],
      fomc: [{ date: "2026-12-09", projections: true }],
      last: { ipca: 0.14, selic: 13.75 },
      focusIpca: { "11/2026": 0.36, "12/2026": 0.68 },
      focusSelic: { "R8/2026": 13.5 },
    },
    "2026-12-07",
    "2027-01-21",
  );
  assert.deepEqual(
    events.map((event) => [
      event.date,
      event.title,
      event.previous,
      event.forecast,
    ]),
    [
      ["2026-12-09", "Decisão do FOMC", null, null],
      ["2026-12-09", "Decisão do Copom", 13.75, 13.5],
      ["2026-12-11", "IPCA", 0.14, 0.36],
      ["2027-01-12", "IPCA", null, 0.68],
    ],
  );
});

const DAY = 86_400_000;

test("spark history: closes kept in order, day change from Yahoo, traded value = volume × price", () => {
  const start = Date.UTC(2026, 11, 3, 13) / 1000;
  const [row] = parseYahooSparkHistory(
    {
      spark: {
        result: [
          {
            symbol: "VALE3.SA",
            response: [
              {
                meta: {
                  regularMarketPrice: 58.4,
                  regularMarketChangePercent: -0.445,
                  regularMarketVolume: 1000,
                  currency: "BRL",
                  longName: "Vale S.A.",
                },
                timestamp: [start, start + 86_400, start + 2 * 86_400],
                indicators: { quote: [{ close: [57, null, 58.4] }] },
              },
            ],
          },
        ],
      },
    },
    (id) => id.replace(".SA", ""),
  );
  assert.equal(row!.symbol, "VALE3");
  assert.equal(row!.changePercent, -0.45);
  assert.equal(row!.volume, "58400.00000000");
  assert.deepEqual(
    row!.closes.map((point) => point.close),
    [57, 58.4],
  );
});

test("returns: from the last close at or before the date; none without history that old", () => {
  const now = Date.UTC(2026, 11, 7);
  const closes = [
    { at: Date.UTC(2025, 11, 31), close: 100 },
    { at: Date.UTC(2026, 10, 6), close: 110 },
    { at: Date.UTC(2026, 11, 4), close: 120 },
  ];
  assert.equal(returnSince(closes, 121, now - 30 * DAY), 10);
  assert.equal(returnSince(closes, 121, Date.UTC(2024, 0, 1)), null);
  const periods = periodReturns(closes, 121, now);
  assert.deepEqual(
    periods.map((period) => [period.id, period.value]),
    [
      ["1m", 10],
      ["3m", 21],
      ["6m", 21],
      ["ytd", 21],
      ["12m", null],
      ["5y", null],
    ],
  );
});

test("asset row: month, year and 12 months, sparkline of the last 30 days", () => {
  const now = Date.UTC(2026, 11, 7);
  const row = buildAssetRow(
    {
      symbol: "WEGE3",
      name: "WEG",
      price: "50.00000000",
      changePercent: 1,
      currency: "BRL",
      volume: null,
      closes: [
        { at: Date.UTC(2025, 11, 5), close: 40 },
        { at: Date.UTC(2025, 11, 31), close: 25 },
        { at: Date.UTC(2026, 10, 6), close: 40 },
        { at: Date.UTC(2026, 10, 20), close: 45 },
        { at: Date.UTC(2026, 11, 4), close: 49.5 },
      ],
    },
    {
      assetClass: "stocks",
      sector: "Bens industriais",
      segment: "Máqs e Equips",
      indexes: [],
    },
    now,
  );
  assert.equal(row.change1m, 25);
  assert.equal(row.changeYtd, 100);
  assert.equal(row.change12m, 25);
  assert.deepEqual(row.spark, [45, 49.5]);
});

test("US lists: no repeated ticker, every one quoted by Yahoo as written, class B with a dash", () => {
  for (const [list, assetClass] of [
    [US_STOCK_LIST, "stocks-us"],
    [US_REIT_LIST, "reits-us"],
  ] as const) {
    const symbols = list.map((item) => item.symbol);
    assert.equal(new Set(symbols).size, symbols.length);
    for (const item of list) {
      assert.deepEqual(instrumentOf(item.symbol, assetClass), { kind: "yahoo", remoteId: item.symbol });
      assert.ok(item.sector.length > 0);
    }
  }
  assert.deepEqual(instrumentOf("BRK.B", "stocks-us"), { kind: "yahoo", remoteId: "BRK-B" });
});
