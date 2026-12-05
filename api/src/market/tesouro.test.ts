import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { toSeries } from "../portfolio/performance.ts";
import { coupons, parseTesouro, parseTitle, titleName, titleSymbol, vnaOn } from "./tesouro.ts";

/** Real rows of the Tesouro Transparente file, plus a pre-2011 duplicate year. */
const CSV = [
  "Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha",
  "Tesouro Selic;01/03/2029;04/12/2026;0,07;0,08;20419,39;20404,39;20404,39",
  "Tesouro Selic;01/03/2029;03/12/2026;0,07;0,08;20409,12;20394,22;20394,22",
  "Tesouro IPCA+ com Juros Semestrais;15/05/2035;04/12/2026;7,10;7,22;4359,02;4350,35;4350,35",
  "Tesouro Prefixado;01/07/2005;03/01/2005;17,5;17,6;920,1;919,5;919,5",
  "Tesouro Prefixado;01/10/2005;03/01/2005;17,6;17,7;880,2;879,6;879,6",
  "Tesouro Educa+;15/12/2030;04/12/2026;6,9;7,0;2900,00;2890,00;2890,00",
].join("\r\n");

describe("title names", () => {
  test("code, Tesouro name and legacy name, any case", () => {
    assert.deepEqual(parseTitle("TD-IPCA-2035"), { code: "IPCA", year: 2035 });
    assert.deepEqual(parseTitle("Tesouro IPCA+ 2035"), { code: "IPCA", year: 2035 });
    assert.deepEqual(parseTitle("tesouro ipca+ com juros semestrais 2045"), { code: "IPCA-JS", year: 2045 });
    assert.deepEqual(parseTitle("NTN-B Principal 2035"), { code: "IPCA", year: 2035 });
    assert.deepEqual(parseTitle("NTN-B 2050"), { code: "IPCA-JS", year: 2050 });
    assert.deepEqual(parseTitle("LFT 2029"), { code: "SELIC", year: 2029 });
    assert.deepEqual(parseTitle("Tesouro Prefixado 2031"), { code: "PRE", year: 2031 });
    assert.deepEqual(parseTitle("NTN-F 2033"), { code: "PRE-JS", year: 2033 });
    assert.deepEqual(parseTitle("Tesouro Renda+ Aposentadoria Extra 2059"), { code: "RENDA", year: 2059 });
    assert.deepEqual(parseTitle("Tesouro Educa+ 2035"), { code: "EDUCA", year: 2035 });
  });

  test("nothing recognisable: null", () => {
    assert.equal(parseTitle("Tesouro Selic"), null);
    assert.equal(parseTitle("CDB Inter 2027"), null);
  });

  test("symbol and display name", () => {
    assert.equal(titleSymbol({ code: "IPCA-JS", year: 2045 }), "TD-IPCA-JS-2045");
    assert.equal(titleName({ code: "SELIC", year: 2029 }), "Tesouro Selic 2029");
  });
});

describe("price file", () => {
  test("titles with maturity and last date; PU Base of the wanted ones, scale 8", () => {
    const { titles, series } = parseTesouro(CSV, new Set(["tesouro:SELIC-2029"]));
    assert.deepEqual(titles.get("tesouro:SELIC-2029"), {
      code: "SELIC",
      year: 2029,
      symbol: "TD-SELIC-2029",
      name: "Tesouro Selic 2029",
      maturity: "2029-03-01",
      lastDate: "2026-12-04",
    });
    assert.deepEqual(series.get("tesouro:SELIC-2029"), [
      { date: "2026-12-03", value: "20394.22000000" },
      { date: "2026-12-04", value: "20404.39000000" },
    ]);
    assert.equal(series.has("tesouro:IPCA-JS-2035"), false);
  });

  test("two of a kind in one year (before 2011): the later maturity", () => {
    assert.equal(parseTesouro(CSV).titles.get("tesouro:PRE-2005")?.maturity, "2005-10-01");
  });

  test("refuses another format", () => {
    assert.throws(() => parseTesouro("a;b;c\n1;2;3"), /fora do formato/);
  });
});

describe("coupons", () => {
  // IPCA of 0,5% every month since June 2000.
  const months: { date: string; value: string }[] = [];
  for (let year = 2000; year <= 2026; year++) {
    for (let month = 1; month <= 12; month++) {
      if (year === 2000 && month < 6) continue;
      months.push({ date: `${year}-${String(month).padStart(2, "0")}-01`, value: "0.5" });
    }
  }
  const ipca = toSeries(months);
  const titles = parseTesouro(CSV).titles;

  test("VNA: R$ 1.000 on 15/07/2000, compounded by each month's IPCA", () => {
    assert.equal(vnaOn("2000-06", ipca), null);
    assert.equal(vnaOn("2000-07", ipca), 1_000_000_000n);
    assert.equal(vnaOn("2000-08", ipca), 1_005_000_000n);
    assert.equal(vnaOn("2000-09", ipca), 1_010_025_000n);
    // A month missing in the chain: no VNA, no coupon.
    assert.equal(vnaOn("2000-08", toSeries([{ date: "2000-08-01", value: "0.5" }])), null);
  });

  test("IPCA+ com Juros: every six months on the maturity's day, 2,956301% of the VNA, held the day before", () => {
    const list = coupons(titles.get("tesouro:IPCA-JS-2035")!, "2026-01-01", "2026-12-05", ipca);
    assert.deepEqual(
      list.map((coupon) => [coupon.exDate, coupon.payDate]),
      [
        ["2026-05-14", "2026-05-15"],
        ["2026-11-14", "2026-11-15"],
      ],
    );
    const vna = vnaOn("2026-05", ipca)!;
    assert.equal(list[0]!.value, `${(vna * 2_956_301n) / 100_000_000n / 1_000_000n}.${String(((vna * 2_956_301n) / 100_000_000n) % 1_000_000n).padStart(6, "0")}00`);
  });

  test("Prefixado com Juros: R$ 48,808848 on 1/1 and 1/7", () => {
    const title = { code: "PRE-JS" as const, year: 2027, symbol: "TD-PRE-JS-2027", name: "", maturity: "2027-01-01", lastDate: "2026-12-04" };
    assert.deepEqual(coupons(title, "2026-01-01", "2027-06-01", ipca), [
      { exDate: "2026-06-30", payDate: "2026-07-01", value: "48.80884800" },
      { exDate: "2026-12-31", payDate: "2027-01-01", value: "48.80884800" },
    ]);
  });

  test("titles without coupons pay none", () => {
    assert.deepEqual(coupons(titles.get("tesouro:SELIC-2029")!, "2020-01-01", "2026-12-05", ipca), []);
    assert.deepEqual(coupons(titles.get("tesouro:EDUCA-2030")!, "2020-01-01", "2026-12-05", ipca), []);
  });
});
