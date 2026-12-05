import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { guessAssetClass, normalizeSymbol, parseDate, parseLocaleNumber, parseTradesCsv, splitCsv } from "./csv.ts";

describe("number and date parsing", () => {
  test("Brazilian and international numbers", () => {
    const cases: [string, string | null][] = [
      ["1.234,56", "1234.56"],
      ["1,234.56", "1234.56"],
      ["36,80", "36.80"],
      ["R$ 36,80", "36.80"],
      ["0.02", "0.02"],
      ["1.000", "1000"],
      ["12.500.000", "12500000"],
      ["-100", "-100"],
      ["(50,00)", "-50.00"],
      ["0,00012345", "0.00012345"],
      ["0.002", "0.002"],
      ["0.500", "0.500"],
      ["abc", null],
      ["", null],
      ["1,2,3.4.5", null],
    ];
    for (const [raw, expected] of cases) assert.equal(parseLocaleNumber(raw), expected, raw);
  });

  test("dates in the formats brokers use, and impossible dates refused", () => {
    assert.equal(parseDate("05/03/2025"), "2025-03-05");
    assert.equal(parseDate("5/3/25"), "2025-03-05");
    assert.equal(parseDate("2025-03-05"), "2025-03-05");
    assert.equal(parseDate("05-03-2025"), "2025-03-05");
    assert.equal(parseDate("2025-03-05T10:00:00"), "2025-03-05");
    assert.equal(parseDate("31/02/2025"), null);
    assert.equal(parseDate("ontem"), null);
  });

  test("quoted fields keep delimiters and quotes inside", () => {
    assert.deepEqual(splitCsv('a;"b;c";"d ""e"""\r\n1;2;3', ";"), [
      ["a", "b;c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });

  test("fractional-market tickers fold into the main one", () => {
    assert.equal(normalizeSymbol(" petr4f "), "PETR4");
    assert.equal(normalizeSymbol("MXRF11F"), "MXRF11");
    // Tesouro: o nome do título, de qualquer jeito, vira o código.
    assert.equal(normalizeSymbol("Tesouro IPCA+ 2035"), "TD-IPCA-2035");
    assert.equal(normalizeSymbol("ntn-b principal 2035"), "TD-IPCA-2035");
    assert.equal(normalizeSymbol("Tesouro Selic"), "TESOURO SELIC");
    // A fund's CNPJ, typed with or without punctuation, is one asset.
    assert.equal(normalizeSymbol("00017024000153"), "00.017.024/0001-53");
    assert.equal(normalizeSymbol("00.017.024/0001-53"), "00.017.024/0001-53");
    assert.equal(normalizeSymbol("00017024000154"), "00017024000154");
    assert.equal(normalizeSymbol("BTC"), "BTC");
  });
});

describe("parseTradesCsv", () => {
  test("B3 investor-area export, semicolons, accents and BOM", () => {
    const csv =
      "﻿Data do Negócio;Tipo de Movimentação;Mercado;Prazo/Vencimento;Instituição;Código de Negociação;Quantidade;Preço;Valor\n" +
      "15/01/2025;Compra;Mercado à Vista;-;XP INVESTIMENTOS;PETR4;100;36,80;3.680,00\n" +
      "20/02/2025;Venda;Mercado Fracionário;-;XP INVESTIMENTOS;PETR4F;7;38,15;267,05\n";
    const { rows, errors } = parseTradesCsv(csv);
    assert.deepEqual(errors, []);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], {
      line: 2, date: "2025-01-15", symbol: "PETR4", type: "buy", quantity: "100", price: "36.80", fees: "0",
      assetClass: undefined, name: undefined,
    });
    assert.equal(rows[1]!.symbol, "PETR4");
    assert.equal(rows[1]!.type, "sell");
  });

  test("hand-made sheet: commas, no type column, negative quantity is a sale", () => {
    const csv = "date,ticker,quantity,price,fees,class\n2025-01-10,BTC,0.005,350000.5,1.99,cripto\n2025-02-10,BTC,-0.002,400000,0,cripto\n";
    const { rows, errors } = parseTradesCsv(csv);
    assert.deepEqual(errors, []);
    assert.equal(rows[0]!.type, "buy");
    assert.equal(rows[0]!.fees, "1.99");
    assert.equal(rows[0]!.assetClass, "crypto");
    assert.equal(rows[1]!.type, "sell");
    assert.equal(rows[1]!.quantity, "0.002");
  });

  test("bad lines are reported by line number; good lines still come through", () => {
    const csv = "Data;Ativo;Tipo;Quantidade;Preço\n31/02/2025;PETR4;Compra;10;30\n01/03/2025;VALE3;Troca;10;60\n02/03/2025;ITUB4;Compra;0;30\n03/03/2025;WEGE3;C;10;50,123\n\n04/03/2025;BBAS3;V;5;27,1234567\n";
    const { rows, errors } = parseTradesCsv(csv);
    assert.deepEqual(rows.map((row) => row.symbol), ["WEGE3"]);
    assert.deepEqual(errors.map((error) => error.line), [2, 3, 4, 7]);
    assert.match(errors[0]!.message, /Data inválida/);
    assert.match(errors[1]!.message, /Troca/);
    assert.match(errors[3]!.message, /6 casas/);
  });

  test("a missing required column names it, and shows what was read", () => {
    const { rows, errors } = parseTradesCsv("Data;Ativo;Qtd\n01/01/2025;PETR4;10\n");
    assert.equal(rows.length, 0);
    assert.match(errors[0]!.message, /preço/);
    assert.match(errors[0]!.message, /Data \| Ativo \| Qtd/);
  });

  test("empty input", () => {
    assert.match(parseTradesCsv("").errors[0]!.message, /vazio/);
    assert.match(parseTradesCsv("Data;Ativo;Quantidade;Preço\n").errors[0]!.message, /Nenhuma linha/);
  });
});

test("asset class guesses for new tickers", () => {
  const cases: [string, string][] = [
    ["PETR4", "stocks"],
    ["VALE3", "stocks"],
    ["TAEE11", "stocks"],
    ["MXRF11", "reit"],
    ["BOVA11", "etf"],
    ["AAPL34", "bdr"],
    ["BTC", "crypto"],
    ["AAPL", "stocks-us"],
    ["TESOURO SELIC 2029", "treasury"],
    ["CDB XP 2027", "other"],
  ];
  for (const [symbol, expected] of cases) assert.equal(guessAssetClass(symbol), expected, symbol);
});
