import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mergeClassRows, targetPerPosition, totalTarget } from "./target-allocation.ts";
import type { AssetClass, WalletClassGroup } from "../types/domain.ts";

const LABELS: Record<string, string> = {
  stocks: "Ações Brasil",
  reit: "FIIs",
  treasury: "Tesouro Direto",
  crypto: "Cripto",
};

const ORDER: Record<string, number> = { stocks: 0, reit: 1, crypto: 2, treasury: 3 };

const labelOf = (assetClass: AssetClass) => LABELS[assetClass] ?? assetClass;
const orderOf = (assetClass: AssetClass) => ORDER[assetClass] ?? 99;

function group(assetClass: AssetClass, share: number, count = 1): WalletClassGroup {
  return {
    assetClass,
    label: labelOf(assetClass),
    count,
    value: "1000.00",
    cost: "900.00",
    profit: "100.00",
    profitPercent: 11.11,
    share,
  };
}

describe("mergeClassRows", () => {
  it("casa cada grupo com a sua meta", () => {
    const rows = mergeClassRows(
      [group("stocks", 30), group("reit", 25)],
      [
        { assetClass: "stocks", percent: 20 },
        { assetClass: "reit", percent: 25 },
      ],
      labelOf,
      orderOf,
    );

    assert.deepEqual(
      rows.map((row) => [row.assetClass, row.share, row.target, row.drift]),
      [
        ["stocks", 30, 20, 10],
        ["reit", 25, 25, 0],
      ],
    );
  });

  it("classe sem meta fica com alvo nulo, não com zero", () => {
    const [row] = mergeClassRows([group("stocks", 30)], [], labelOf, orderOf);

    // Zero afirmaria uma decisão que ninguém tomou.
    assert.equal(row.target, null);
    assert.equal(row.drift, null);
  });

  it("meta sem posição vira linha zerada", () => {
    const rows = mergeClassRows(
      [group("stocks", 100)],
      [
        { assetClass: "stocks", percent: 90 },
        { assetClass: "treasury", percent: 10 },
      ],
      labelOf,
      orderOf,
    );

    const treasury = rows.find((row) => row.assetClass === "treasury");
    assert.ok(treasury, "a classe só com meta precisa aparecer");
    assert.equal(treasury.label, "Tesouro Direto");
    assert.equal(treasury.count, 0);
    assert.equal(treasury.value, "0.00");
    assert.equal(treasury.share, 0);
    assert.equal(treasury.target, 10);
    assert.equal(treasury.drift, -10);
  });

  it("as classes vazias vão para o fim, cada bloco na ordem canônica", () => {
    const rows = mergeClassRows(
      [group("reit", 40), group("stocks", 60)],
      [
        { assetClass: "treasury", percent: 10 },
        { assetClass: "crypto", percent: 5 },
        { assetClass: "stocks", percent: 60 },
      ],
      labelOf,
      orderOf,
    );

    assert.deepEqual(
      rows.map((row) => row.assetClass),
      ["stocks", "reit", "crypto", "treasury"],
    );
  });

  it("não repete classe que tem posição e meta", () => {
    const rows = mergeClassRows(
      [group("stocks", 100)],
      [{ assetClass: "stocks", percent: 100 }],
      labelOf,
      orderOf,
    );

    assert.equal(rows.length, 1);
  });
});

describe("targetPerPosition", () => {
  it("divide a meta da classe por igual entre as posições", () => {
    // Sete ações com meta de 30% dão 4,29% cada.
    assert.equal(targetPerPosition(30, 7), 4.29);
    assert.equal(targetPerPosition(25, 2), 12.5);
  });

  it("sem meta ou sem posição, não há alvo por ativo", () => {
    assert.equal(targetPerPosition(null, 3), null);
    assert.equal(targetPerPosition(30, 0), null);
  });
});

describe("totalTarget", () => {
  it("soma as metas", () => {
    assert.equal(
      totalTarget([
        { assetClass: "stocks", percent: 30 },
        { assetClass: "reit", percent: 25 },
        { assetClass: "crypto", percent: 5 },
      ]),
      60,
    );
  });

  it("lista vazia soma zero", () => {
    assert.equal(totalTarget([]), 0);
  });
});
