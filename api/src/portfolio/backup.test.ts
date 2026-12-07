import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BackupSchema, buildBackup, LayoutSchema } from "./backup.ts";

const source = {
  assets: [
    {
      id: "a1",
      symbol: "PETR4",
      name: "Petrobras",
      assetClass: "stocks" as const,
    },
    {
      id: "a2",
      symbol: "CDB-INTER-2027",
      name: "CDB Inter",
      assetClass: "fixed" as const,
    },
    { id: "a3", symbol: "VALE3", name: "Vale", assetClass: "stocks" as const }, // sem lançamento
  ],
  terms: [
    {
      assetId: "a2",
      product: "cdb" as const,
      issuer: "Inter",
      indexer: "cdi" as const,
      rate: "110.0000",
      startDate: "2025-01-10",
      maturity: "2027-01-10",
    },
  ],
  entries: [
    {
      assetId: "a1",
      type: "buy" as const,
      date: "2025-01-02",
      quantity: "100.00000000",
      price: "30.500000",
      fees: "4.90",
      splitFrom: null,
      splitTo: null,
    },
    {
      assetId: "a2",
      type: "buy" as const,
      date: "2025-01-10",
      quantity: "5.00000000",
      price: "1000.000000",
      fees: "0.00",
      splitFrom: null,
      splitTo: null,
    },
    {
      assetId: "a1",
      type: "split" as const,
      date: "2025-06-01",
      quantity: "0.00000000",
      price: "0.000000",
      fees: "0.00",
      splitFrom: 1,
      splitTo: 2,
    },
  ],
  plan: {
    targets: [{ assetClass: "stocks" as const, percent: 60 }],
    passiveIncome: "1500.00",
    wealthTarget: null,
    wealthDate: null,
    monthlyContribution: null,
    layout: {
      order: ["portfolio", "sentiment"],
      hidden: [],
      spans: { left: 3 },
      heights: { portfolio: 320 },
    },
    watchlist: [{ symbol: "PETR4", assetClass: "stocks" }],
  },
};

describe("backup", () => {
  it("monta o arquivo compacto, sem zeros à direita e sem ativo nunca usado", () => {
    const backup = buildBackup(source, new Date("2026-12-05T12:00:00Z"));
    assert.deepEqual(
      backup.assets.map((asset) => asset.symbol),
      ["PETR4", "CDB-INTER-2027"],
    );
    assert.deepEqual(backup.entries[0], [
      0,
      "buy",
      "2025-01-02",
      "100",
      "30.5",
      "4.9",
      null,
      null,
    ]);
    assert.deepEqual(backup.entries[2], [
      0,
      "split",
      "2025-06-01",
      "0",
      "0",
      "0",
      1,
      2,
    ]);
    assert.equal(backup.assets[1]!.fixedIncome?.rate, "110");
    // O próprio arquivo passa na validação de restauração.
    assert.equal(
      BackupSchema.safeParse(JSON.parse(JSON.stringify(backup))).success,
      true,
    );
  });

  it("recusa outro formato, outra versão e lançamento quebrado", () => {
    const good = JSON.parse(JSON.stringify(buildBackup(source, new Date())));
    const message = (value: unknown) => {
      const result = BackupSchema.safeParse(value);
      return result.success ? null : result.error.issues[0]!.message;
    };
    assert.match(
      message({ ...good, format: "outra-coisa" })!,
      /não é um backup do Hynor/,
    );
    assert.match(message({ ...good, version: 99 })!, /atualize o Hynor/);
    assert.match(
      message({
        ...good,
        entries: [[7, "buy", "2025-01-02", "1", "1", "0", null, null]],
      })!,
      /ativo que não existe/,
    );
    assert.match(
      message({
        ...good,
        entries: [[0, "split", "2025-01-02", "0", "0", "0", 2, 2]],
      })!,
      /incompleto/,
    );
    assert.match(
      message({ ...good, assets: [good.assets[0], good.assets[0]] })!,
      /repetido/,
    );
  });

  it("layout: ids curtos, larguras e alturas em faixa", () => {
    assert.equal(LayoutSchema.safeParse(source.plan.layout).success, true);
    assert.equal(
      LayoutSchema.safeParse({ ...source.plan.layout, spans: { left: 40 } })
        .success,
      false,
    );
    assert.equal(
      LayoutSchema.safeParse({ ...source.plan.layout, order: ["<script>"] })
        .success,
      false,
    );
  });
});
