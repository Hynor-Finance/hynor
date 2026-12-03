import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { csvDate, csvDecimal, toCsv, transactionsCsv } from "./csv-export.ts";
import type { Transaction } from "../types/domain.ts";

describe("toCsv", () => {
  it("abre com BOM, separa por ponto e vírgula e fecha com CRLF", () => {
    const csv = toCsv(["A", "B"], [["1", "2"]]);
    assert.equal(csv, "﻿A;B\r\n1;2\r\n");
  });

  it("protege célula com separador, aspas ou quebra de linha", () => {
    const csv = toCsv(["x"], [['Fundo; "ABC"'], ["linha\nquebrada"], [null]]);
    assert.equal(csv, '﻿x\r\n"Fundo; ""ABC"""\r\n"linha\nquebrada"\r\n\r\n');
  });
});

describe("formatos pt-BR", () => {
  it("troca o ponto decimal por vírgula sem passar por float", () => {
    assert.equal(csvDecimal("0.10000001"), "0,10000001");
    assert.equal(csvDecimal("-1234.5"), "-1234,5");
    assert.equal(csvDecimal("12"), "12");
  });

  it("escreve data como DD/MM/AAAA", () => {
    assert.equal(csvDate("2026-03-10"), "10/03/2026");
  });
});

describe("transactionsCsv", () => {
  it("chama de grupamento o desdobramento que reduz a quantidade", () => {
    const base: Transaction = {
      id: "1",
      type: "split",
      symbol: "MGLU3",
      name: "Magazine Luiza",
      assetClass: "stocks",
      date: "2024-05-02",
      quantity: "0",
      price: "0",
      fees: "0",
      total: "0",
      ratio: { from: 10, to: 1 },
    };
    const [, row] = transactionsCsv([base], () => "Ações Brasil").split("\r\n");
    assert.equal(row, "02/05/2024;Grupamento;MGLU3;Magazine Luiza;Ações Brasil;0;0;0;0;10:1");
  });
});
