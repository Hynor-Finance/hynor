import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseFixed, PRICE, QTY } from "../common/decimal.ts";
import { darfDueDate, incomeTaxReport, taxCategory } from "./income-tax.ts";
import type { LedgerEntry } from "./ledger.ts";
import type { AssetRow } from "./views.ts";

const PETR: AssetRow = { id: "petr", symbol: "PETR4", name: "Petrobras", assetClass: "stocks" };
const BOVA: AssetRow = { id: "bova", symbol: "BOVA11", name: "iShares Ibovespa", assetClass: "etf" };
const MXRF: AssetRow = { id: "mxrf", symbol: "MXRF11", name: "Maxi Renda", assetClass: "reit" };
const BTC: AssetRow = { id: "btc", symbol: "BTC", name: "Bitcoin", assetClass: "crypto" };
const AAPL: AssetRow = { id: "aapl", symbol: "AAPL", name: "Apple", assetClass: "stocks-us" };
const NTNB: AssetRow = { id: "ntnb", symbol: "TD-IPCA-2035", name: "Tesouro IPCA+ 2035", assetClass: "treasury" };
const ASSETS = [PETR, BOVA, MXRF, BTC, AAPL, NTNB];

let seq = 0;
const entry = (asset: AssetRow, type: "buy" | "sell", date: string, quantity: string, price: string, fees = "0"): LedgerEntry => ({
  id: `e${++seq}`,
  seq,
  assetId: asset.id,
  type,
  date,
  quantity: parseFixed(quantity, QTY),
  price: parseFixed(price, PRICE),
  fees: parseFixed(fees, 2),
});

const report = (entries: LedgerEntry[], year = 2026, today = "2026-12-05") => incomeTaxReport(ASSETS, entries, [], year, today);
const month = (result: ReturnType<typeof report>, key: string) => result.months.find((row) => row.month === key)!;

describe("taxCategory", () => {
  it("separa ações, mercado comum, FII, cripto, exterior e o retido na fonte", () => {
    assert.equal(taxCategory(PETR), "shares");
    assert.equal(taxCategory({ symbol: "TAEE11", assetClass: "stocks" }), "common"); // unit
    assert.equal(taxCategory(BOVA), "common");
    assert.equal(taxCategory(MXRF), "fii");
    assert.equal(taxCategory(BTC), "crypto");
    assert.equal(taxCategory(AAPL), "abroad");
    assert.equal(taxCategory(NTNB), null);
  });
});

describe("imposto mensal", () => {
  it("ações: isento com vendas até R$ 20 mil; acima, 15% menos o IRRF de 0,005%", () => {
    const result = report([
      entry(PETR, "buy", "2026-01-05", "1000", "30"),
      entry(PETR, "sell", "2026-02-10", "500", "36"), // vende 18 mil, ganha 3 mil: isento
      entry(PETR, "sell", "2026-03-10", "500", "50"), // vende 25 mil, ganha 10 mil
    ]);
    assert.deepEqual([month(result, "2026-02").sharesExempt, month(result, "2026-02").darf], [true, "0.00"]);
    const march = month(result, "2026-03");
    assert.deepEqual([march.sharesResult, march.tax, march.irrf, march.darf, march.due], ["10000.00", "1500.00", "1.25", "1498.75", "2026-04-30"]);
    assert.equal(result.income.exempt.find((line) => line.code === "20")?.amount, "3000.00");
  });

  it("prejuízo em mês isento fica para compensar; ETF não tem isenção", () => {
    const result = report([
      entry(PETR, "buy", "2026-01-05", "1000", "30"),
      entry(PETR, "sell", "2026-02-10", "300", "28"), // prejuízo de 600 com 8,4 mil vendidos
      entry(BOVA, "buy", "2026-01-05", "100", "100"),
      entry(BOVA, "sell", "2026-03-10", "50", "120"), // ganho de 1.000 em 6 mil vendidos
    ]);
    assert.equal(month(result, "2026-02").tax, "0.00");
    // 1.000 − 600 = 400 × 15% = 60.
    assert.equal(month(result, "2026-03").tax, "60.00");
  });

  it("FII a 20% com prejuízo próprio; abaixo de R$ 10 o DARF passa para o mês seguinte", () => {
    const result = report([
      entry(MXRF, "buy", "2026-01-05", "1000", "10"),
      entry(MXRF, "sell", "2026-02-10", "100", "9"), // −100
      entry(MXRF, "sell", "2026-03-10", "100", "11.30"), // +130 − 100 = 30 × 20% = 6
      entry(MXRF, "sell", "2026-04-10", "100", "10.25"), // +25 × 20% = 5 → 11 com o anterior
    ]);
    assert.deepEqual([month(result, "2026-03").tax, month(result, "2026-03").darf, month(result, "2026-03").carried], ["6.00", "0.00", "6.00"]);
    assert.equal(month(result, "2026-04").darf, "11.00");
  });

  it("day trade: contra as compras do dia, 20%, 1% retido; a posição anterior não muda", () => {
    const result = report([
      entry(PETR, "buy", "2026-01-05", "100", "8"),
      entry(PETR, "buy", "2026-05-04", "100", "10"),
      entry(PETR, "sell", "2026-05-04", "100", "12"), // +200 de day trade
    ]);
    const may = month(result, "2026-05");
    assert.deepEqual([may.daytradeResult, may.sharesResult, may.tax, may.irrf, may.darf], ["200.00", "0.00", "40.00", "2.00", "38.00"]);
    // Sobram as 100 de R$ 8.
    assert.equal(result.assets.find((item) => item.symbol === "PETR4")?.current, "800.00");
  });

  it("cripto: isento até R$ 35 mil vendidos no mês, DARF 4600 acima", () => {
    const result = report([
      entry(BTC, "buy", "2026-01-05", "1", "300000"),
      entry(BTC, "sell", "2026-02-10", "0.1", "340000"), // 34 mil: isento
      entry(BTC, "sell", "2026-03-10", "0.2", "350000"), // 70 mil, ganho de 10 mil
    ]);
    assert.equal(month(result, "2026-02").darfCrypto, "0.00");
    assert.deepEqual([month(result, "2026-03").darfCrypto, month(result, "2026-03").darf], ["1500.00", "0.00"]);
  });

  it("prejuízos de anos anteriores continuam valendo", () => {
    const result = report([
      entry(MXRF, "buy", "2025-01-05", "1000", "10"),
      entry(MXRF, "sell", "2025-06-10", "500", "9"), // −500
      entry(MXRF, "sell", "2026-03-10", "500", "12"), // +1.000 − 500
    ]);
    assert.equal(month(result, "2026-03").tax, "100.00");
    assert.equal(result.losses.fii, "0.00");
  });

  it("vencimento: último dia útil do mês seguinte", () => {
    assert.equal(darfDueDate("2026-01"), "2026-02-27"); // 28/02 é sábado
    assert.equal(darfDueDate("2026-11"), "2026-12-31");
  });
});

describe("declaração anual", () => {
  it("bens em 31/12 pelo custo, com código quando é certo; exterior anual a 15%", () => {
    const entries = [
      entry(PETR, "buy", "2025-03-05", "100", "30", "5"),
      entry(PETR, "buy", "2026-02-05", "100", "40"),
      entry(NTNB, "buy", "2025-05-05", "1", "3000"),
      entry(NTNB, "sell", "2026-05-05", "1", "3200"),
      entry(AAPL, "buy", "2025-04-01", "10", "1000"),
      entry(AAPL, "sell", "2026-04-01", "10", "1200"),
    ];
    const result = incomeTaxReport(ASSETS, entries, [
      { kind: "dividendo", currency: "BRL", exDate: "2026-03-01", payDate: "2026-03-20", gross: "50.00", withholding: "0.00", total: "50.00" },
      { kind: "dividendo", currency: "USD", exDate: "2026-05-01", payDate: "2026-05-15", gross: "100.00", withholding: "30.00", total: "70.00" },
      { kind: "jcp", currency: "BRL", exDate: "2025-03-01", payDate: "2025-12-20", gross: "10.00", withholding: "1.50", total: "8.50" },
    ], 2026, "2026-12-05");
    const petr = result.assets.find((item) => item.symbol === "PETR4")!;
    assert.deepEqual([petr.code, petr.previous, petr.current], ["03-01", "3005.00", "7005.00"]);
    const ntnb = result.assets.find((item) => item.symbol === "TD-IPCA-2035")!;
    assert.deepEqual([ntnb.code, ntnb.previous, ntnb.current], ["04-02", "3000.00", "0.00"]);
    assert.deepEqual(result.income.exempt.map((line) => [line.code, line.amount]), [["09", "50.00"]]);
    assert.deepEqual(result.income.exclusive, []); // o JCP foi pago em 2025
    // (2.000 de ganho + 100 de dividendo) × 15% = 315, menos 15 do crédito no exterior.
    assert.deepEqual([result.abroad.gains, result.abroad.tax], ["2000.00", "300.00"]);
    assert.deepEqual(result.years, [2026, 2025]);
  });
});
