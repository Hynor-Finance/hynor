import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseFixed, PRICE, QTY } from "./decimal.ts";
import { buildDividends, type DividendRow } from "./dividends.ts";
import { toSeries } from "./performance.ts";
import type { AssetRow, EntryRow } from "./views.ts";

const ITSA: AssetRow = { id: "a-itsa", symbol: "ITSA4", name: "Itaúsa", assetClass: "stocks" };
const MXRF: AssetRow = { id: "a-mxrf", symbol: "MXRF11", name: "Maxi Renda", assetClass: "reit" };
const AAPL: AssetRow = { id: "a-aapl", symbol: "AAPL", name: "Apple", assetClass: "stocks-us" };

let seq = 0;
const trade = (asset: AssetRow, type: "buy" | "sell", date: string, quantity: string, price = "10"): EntryRow => ({
  id: `e${++seq}`,
  seq,
  assetId: asset.id,
  type,
  date,
  quantity: parseFixed(quantity, QTY),
  price: parseFixed(price, PRICE),
  fees: 0n,
  createdAt: new Date(),
});

const event = (sourceKey: string, isin: string, exDate: string, payDate: string | null, value: string, kind: DividendRow["kind"], currency = "BRL"): DividendRow => ({
  sourceKey,
  isin,
  exDate,
  payDate,
  value,
  kind,
  currency,
  relatedTo: "",
});

const TODAY = "2026-12-02";

describe("buildDividends", () => {
  it("conta a quantidade do fim da data-com: compra no dia recebe, venda no dia não", () => {
    const entries = [
      trade(ITSA, "buy", "2026-05-04", "100"),
      trade(ITSA, "buy", "2026-06-18", "50"), // na data-com: recebe
      trade(ITSA, "sell", "2026-08-31", "30"), // na data-com: já não recebe por elas
    ];
    const rows = [
      event("b3-company:ITSA", "BRITSAACNPR7", "2026-06-18", "2026-08-28", "0.13800000", "jcp"),
      event("b3-company:ITSA", "BRITSAACNPR7", "2026-08-31", "2026-10-01", "0.02424250", "jcp"),
      // ON: não é o ativo da carteira.
      event("b3-company:ITSA", "BRITSAACNOR0", "2026-08-31", "2026-10-01", "0.02424250", "jcp"),
    ];
    const report = buildDividends([ITSA], entries, rows, TODAY, null);
    assert.deepEqual(
      report.payments.map((payment) => [payment.exDate, payment.quantity, payment.gross, payment.withholding, payment.total]),
      [
        ["2026-08-31", "120", "2.91", "0.44", "2.47"],
        ["2026-06-18", "150", "20.70", "3.11", "17.59"],
      ],
    );
  });

  it("JCP retém 15%; rendimento de FII é isento", () => {
    const entries = [trade(MXRF, "buy", "2026-01-05", "1000")];
    const rows = [event("b3-fund:MXRF", "BRMXRFCTF008", "2026-10-30", "2026-11-16", "0.09500000", "rendimento")];
    const [payment] = buildDividends([MXRF], entries, rows, TODAY, null).payments;
    assert.equal(payment!.gross, "95.00");
    assert.equal(payment!.withholding, "0.00");
    assert.equal(payment!.total, "95.00");
  });

  it("anunciado: pagamento no futuro, fora da soma dos meses", () => {
    const entries = [trade(MXRF, "buy", "2026-01-05", "1000")];
    const rows = [
      event("b3-fund:MXRF", "BRMXRFCTF008", "2026-10-30", "2026-11-16", "0.09500000", "rendimento"),
      event("b3-fund:MXRF", "BRMXRFCTF008", "2026-11-30", "2026-12-14", "0.09500000", "rendimento"),
    ];
    const report = buildDividends([MXRF], entries, rows, TODAY, null);
    assert.deepEqual(report.payments.map((payment) => payment.status), ["announced", "paid"]);
    assert.equal(report.total, "95.00");
    assert.equal(report.months.at(-2)!.month, "2026-11");
    assert.equal(report.months.at(-2)!.value, "95.00");
    assert.equal(report.months.length, 12);
    // Sobre o custo de 1000 × 10.
    assert.equal(report.yieldOnCost, 0.95);
    assert.deepEqual(report.bySymbol, [{ symbol: "MXRF11", name: "Maxi Renda", assetClass: "reit", total: "95.00", share: 100 }]);
  });

  it("dólar: convertido pela PTAX e com 30% retido", () => {
    const entries = [trade(AAPL, "buy", "2026-01-05", "10", "1000")];
    const rows = [event("yahoo:AAPL", "", "2026-08-11", null, "0.26000000", "dividendo", "USD")];
    const fx = toSeries([{ date: "2026-08-10", value: "5.50000000" }]);
    const [payment] = buildDividends([AAPL], entries, rows, TODAY, fx).payments;
    assert.equal(payment!.perShare, "1.43");
    assert.equal(payment!.gross, "14.30");
    assert.equal(payment!.withholding, "4.29");
    assert.equal(payment!.total, "10.01");
    assert.equal(payment!.payDate, null);
    assert.equal(payment!.status, "paid");
  });

  it("fora da janela de doze meses não entra; sem posição na data-com também não", () => {
    const entries = [trade(MXRF, "buy", "2025-06-02", "100"), trade(MXRF, "sell", "2026-03-02", "100")];
    const rows = [
      event("b3-fund:MXRF", "BRMXRFCTF008", "2025-07-31", "2025-08-14", "0.10000000", "rendimento"),
      event("b3-fund:MXRF", "BRMXRFCTF008", "2026-01-30", "2026-02-13", "0.10000000", "rendimento"),
      event("b3-fund:MXRF", "BRMXRFCTF008", "2026-04-30", "2026-05-15", "0.10000000", "rendimento"),
    ];
    const report = buildDividends([MXRF], entries, rows, TODAY, null);
    assert.deepEqual(report.payments.map((payment) => payment.payDate), ["2026-02-13"]);
  });
});
