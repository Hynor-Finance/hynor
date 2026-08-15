import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mergeClassRows,
  rebalanceToTarget,
  targetPerPosition,
  totalTarget,
} from "./target-allocation.ts";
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
    dailyChangePercent: 0.4,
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

describe("rebalanceToTarget", () => {
  /** Total de R$ 1.867,00, meta de 4,29%, posição de R$ 21,10. */
  it("calcula o aporte que leva a posição à meta", () => {
    const resultado = rebalanceToTarget(2110, 186_700, 4.29);

    assert.ok(resultado);
    assert.equal(resultado.action, "buy");
    // (4,29 · 186700 − 100 · 2110) / (100 − 4,29) = 6164 centavos.
    assert.equal(resultado.cents, 6164);
  });

  it("calcula quanto vender quando a posição passou da meta", () => {
    const resultado = rebalanceToTarget(15_100, 187_340, 4.29);

    assert.ok(resultado);
    assert.equal(resultado.action, "sell");
    assert.equal(resultado.cents, 7380);
  });

  it("o aporte calculado leva a participação exatamente à meta", () => {
    const total = 24_919_600;
    const valor = 3_215_000;
    const meta = 20;
    const resultado = rebalanceToTarget(valor, total, meta);

    assert.ok(resultado);
    const novaParticipacao =
      ((valor + resultado.cents) / (total + resultado.cents)) * 100;
    // Um centavo de folga: o resultado é arredondado para centavo inteiro.
    assert.ok(Math.abs(novaParticipacao - meta) < 0.001, `${novaParticipacao}`);
  });

  it("posição já na meta não pede movimento", () => {
    assert.equal(rebalanceToTarget(2000, 10_000, 20), null);
  });

  it("sem meta, sem cálculo", () => {
    assert.equal(rebalanceToTarget(2000, 10_000, null), null);
    // 100% exigiria zerar todo o resto — decisão sobre as outras classes.
    assert.equal(rebalanceToTarget(2000, 10_000, 100), null);
  });
});
