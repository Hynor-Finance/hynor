import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { AUTONOMY, permits } from "./autonomy.ts";
import { coverageOf, mergePeriods, monthBounds } from "./coverage.ts";
import { diffTotals } from "./diff.ts";
import { canonical, fingerprint } from "./fingerprint.ts";

describe("cobertura", () => {
  it("um extrato até o dia 15 confere até o dia 15, e o resto do mês é lacuna", () => {
    const c = coverageOf([{ start: "2026-12-01", end: "2026-12-15" }], "2026-12-01", "2026-12-31");
    assert.equal(c.coveredUntil, "2026-12-15");
    assert.deepEqual(c.gaps, [{ start: "2026-12-16", end: "2026-12-31" }]);
    assert.equal(c.complete, false);
  });

  it("períodos que se encostam viram uma corrente; um buraco no meio quebra a corrente", () => {
    const touching = coverageOf(
      [
        { start: "2026-12-16", end: "2026-12-31" },
        { start: "2026-12-01", end: "2026-12-15" },
      ],
      "2026-12-01",
      "2026-12-31",
    );
    assert.equal(touching.coveredUntil, "2026-12-31");
    assert.equal(touching.complete, true);

    const hole = coverageOf(
      [
        { start: "2026-12-01", end: "2026-12-10" },
        { start: "2026-12-20", end: "2026-12-31" },
      ],
      "2026-12-01",
      "2026-12-31",
    );
    assert.equal(hole.coveredUntil, "2026-12-10");
    assert.deepEqual(hole.gaps, [{ start: "2026-12-11", end: "2026-12-19" }]);
  });

  it("sem fonte no primeiro dia não há conferência; fontes sobrepostas não contam duas vezes", () => {
    assert.equal(coverageOf([{ start: "2026-12-05", end: "2026-12-31" }], "2026-12-01", "2026-12-31").coveredUntil, null);
    assert.equal(coverageOf([], "2026-12-01", "2026-12-31").gaps.length, 1);
    assert.deepEqual(
      mergePeriods([
        { start: "2026-11-20", end: "2026-12-10" },
        { start: "2026-12-01", end: "2026-12-05" },
      ]),
      [{ start: "2026-11-20", end: "2026-12-10" }],
    );
  });

  it("limites do mês, inclusive fevereiro bissexto", () => {
    assert.deepEqual(monthBounds("2026-12"), { start: "2026-12-01", end: "2026-12-31" });
    assert.deepEqual(monthBounds("2028-02"), { start: "2028-02-01", end: "2028-02-29" });
  });
});

describe("impressão digital", () => {
  it("a ordem das chaves não muda o hash; o conteúdo muda", () => {
    assert.equal(canonical({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
    assert.equal(fingerprint({ a: 1, b: 2 }), fingerprint({ b: 2, a: 1 }));
    assert.notEqual(fingerprint({ a: 1 }), fingerprint({ a: 2 }));
  });
});

describe("diferença entre fechamentos", () => {
  it("só o que mudou, em centavos exatos", () => {
    assert.deepEqual(diffTotals({ despesas: "1823.51", receitas: "2820.00" }, { despesas: "1836.51", receitas: "2820.00" }), [
      { key: "despesas", before: "1823.51", after: "1836.51", delta: "13.00" },
    ]);
    assert.deepEqual(diffTotals(null, { saldo: "0.10" }), [{ key: "saldo", before: null, after: "0.10", delta: "0.10" }]);
    assert.deepEqual(diffTotals({ a: "1.00" }, { a: "1.00" }), []);
  });
});

describe("autonomia", () => {
  it("automático sempre, com confirmação só confirmado, proibido nunca", () => {
    assert.equal(permits("recalculate", false), true);
    assert.equal(permits("accept-recurrence", false), false);
    assert.equal(permits("accept-recurrence", true), true);
    assert.equal(permits("move-money", true), false);
    assert.equal(permits("send-order", true), false);
    for (const level of Object.values(AUTONOMY)) assert.ok(["automatic", "confirm", "forbidden"].includes(level));
  });
});
