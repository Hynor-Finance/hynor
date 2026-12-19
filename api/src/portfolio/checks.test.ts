import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkDividends, checkTargets, classifyLine, mentions, monthCredits, type CashLine, type ExpectedCredit } from "./checks.ts";
import { explainMonth } from "./variation.ts";

const xpml: ExpectedCredit = { id: "e-xpml", symbol: "XPML11", kind: "dividend", exDate: "2026-12-12", payDate: "2026-12-23", total: "7.20" };
const vulc: ExpectedCredit = { id: "e-vulc", symbol: "VULC3", kind: "dividend", exDate: "2026-12-15", payDate: "2026-12-29", total: "0.51" };
const line = (id: string, date: string, description: string, amount: string): CashLine => ({ id, broker: "XP", date, description, amount });
const run = (today: string, events: ExpectedCredit[], lines: CashLine[], periods: { start: string; end: string }[], extra: Partial<Parameters<typeof checkDividends>[0]> = {}) =>
  checkDividends({ today, events, lines, linked: new Map(), manual: [], brokers: new Map(periods.length ? [["XP", periods]] : []), ...extra });

describe("conferência de proventos (I01)", () => {
  it("antes da data: previsto; depois, sem extrato: aguarda o extrato e pede uma vez", () => {
    const before = run("2026-12-19", [xpml, vulc], [], []);
    assert.equal(before.status.get("e-xpml")!.status, "announced");
    assert.equal(before.issues["investimentos:extrato:"].length, 0);
    const after = run("2026-12-24", [xpml, vulc], [], []);
    assert.equal(after.status.get("e-xpml")!.status, "awaiting-statement");
    assert.match(after.issues["investimentos:extrato:"][0]!.title, /provento de XPML11, preciso do extrato/);
  });

  it("crédito de R$ 7,00 para R$ 7,20: R$ 0,20 a esclarecer, sem inventar causa e sem vincular", () => {
    const result = run("2026-12-26", [xpml], [line("l1", "2026-12-23", "RENDIMENTOS XPML11", "7.00")], [{ start: "2026-12-01", end: "2026-12-26" }]);
    const [issue] = result.issues["investimentos:provento:"];
    assert.equal(issue!.kind, "difference");
    assert.match(issue!.detail!, /Ficam R\$ 0,20 a esclarecer/);
    assert.doesNotMatch(issue!.detail!, /porque|devido/);
    assert.equal(result.links.length, 0);
    assert.equal(result.status.get("e-xpml")!.status, "difference");
  });

  it("valor exato com o nome do ativo: vincula sozinho; o vínculo seguinte confirma, sem pendência", () => {
    const l = line("l1", "2026-12-23", "RENDIMENTOS XPML 11", "7.20");
    const first = run("2026-12-26", [xpml], [l], [{ start: "2026-12-01", end: "2026-12-26" }]);
    assert.deepEqual(first.links, [{ eventId: "e-xpml", lineId: "l1" }]);
    const again = run("2026-12-26", [xpml], [l], [{ start: "2026-12-01", end: "2026-12-26" }], { linked: new Map([["e-xpml", "l1"]]) });
    assert.equal(again.links.length, 0);
    assert.deepEqual(again.status.get("e-xpml"), { status: "confirmed", source: "statement", amount: "7.20", date: "2026-12-23", difference: "0.00", lineId: "l1" });
  });

  it("vínculo desfeito pela pessoa não volta", () => {
    const l = line("l1", "2026-12-23", "RENDIMENTOS XPML11", "7.20");
    const result = run("2026-12-26", [xpml], [l], [{ start: "2026-12-01", end: "2026-12-26" }], { refused: new Set(["e-xpml|l1"]) });
    assert.equal(result.links.length, 0);
    assert.equal(result.issues["investimentos:provento:"][0]!.kind, "missing");
  });

  it("extrato cobre a data e o crédito não veio: pendência de ausência", () => {
    const result = run("2026-12-26", [xpml], [], [{ start: "2026-12-01", end: "2026-12-26" }]);
    assert.equal(result.issues["investimentos:provento:"][0]!.kind, "missing");
  });

  it("confirmação manual fica identificada, com a diferença", () => {
    const result = run("2026-12-26", [xpml], [], [], { manual: [{ eventId: "e-xpml", amount: "7.00", date: "2026-12-23", note: "app da corretora" }] });
    assert.deepEqual(result.status.get("e-xpml"), { status: "confirmed", source: "manual", amount: "7.00", date: "2026-12-23", difference: "-0.20", note: "app da corretora" });
    assert.equal(result.issues["investimentos:extrato:"].length, 0);
  });

  it("p. 19: dezembro com R$ 14,42 previstos, R$ 6,71 recebidos e R$ 7,71 nos dias 23 e 29", () => {
    const paid: ExpectedCredit[] = [
      { id: "p1", symbol: "MXRF11", kind: "dividend", exDate: "2026-12-01", payDate: "2026-12-12", total: "3.30" },
      { id: "p2", symbol: "HGLG11", kind: "dividend", exDate: "2026-12-01", payDate: "2026-12-12", total: "3.41" },
    ];
    const events = [...paid, xpml, vulc];
    const lines = [line("a", "2026-12-12", "RENDIMENTOS MXRF11", "3.30"), line("b", "2026-12-12", "RENDIMENTOS HGLG11", "3.41")];
    const result = run("2026-12-19", events, lines, [{ start: "2026-12-01", end: "2026-12-19" }]);
    const month = monthCredits(events, result.status, "2026-12-19");
    assert.deepEqual(month, { month: "2026-12", expected: "14.42", confirmed: "6.71", toCheck: "0.00", upcoming: "7.71", upcomingDays: ["23", "29"] });
  });

  it("reconhece o ativo na descrição, com ou sem espaço", () => {
    assert.equal(mentions("VULC3", "DIVIDENDOS VULC 3 12/2026"), true);
    assert.equal(mentions("XPML11", "RENDIMENTOS HGLG11"), false);
  });
});

describe("metas (I02)", () => {
  const labelOf = (c: string) => c;
  const groups = [{ assetClass: "reit", label: "FIIs", share: 51.5 }, { assetClass: "stocks", label: "Ações", share: 48.5 }];

  it("FIIs em 51,5% com meta confirmada de 15%: desvio de 36,5 p.p.; o modelo didático não entra", () => {
    const result = checkTargets({ today: "2026-12-19", groups, targets: [{ assetClass: "reit", percent: 15 }, { assetClass: "stocks", percent: 85 }], tolerance: 5, oldestQuote: "2026-12-18", labelOf });
    const reit = result.rows.find((r) => r.assetClass === "reit")!;
    assert.equal(reit.deviation, 36.5);
    assert.equal(result.status, "outside");
    assert.equal(result.issues[0]!.title, "FIIs em 51,5%, meta de 15%");
    assert.match(result.issues[0]!.detail!, /36,5 p\.p\. acima/);
    assert.deepEqual(result.issues[0]!.evidence, { target: 15, tolerance: 5, direction: "acima" });
  });

  it("sem meta gravada: só a composição, sem desvio nem aviso", () => {
    const result = checkTargets({ today: "2026-12-19", groups, targets: null, tolerance: 5, oldestQuote: "2026-12-18", labelOf });
    assert.equal(result.status, "no-target");
    assert.equal(result.rows.every((r) => r.deviation === null), true);
    assert.equal(result.issues.length, 0);
  });

  it("cotações velhas suspendem o aviso e dizem a data", () => {
    const result = checkTargets({ today: "2026-12-19", groups, targets: [{ assetClass: "reit", percent: 15 }], tolerance: 5, oldestQuote: "2026-12-05", labelOf });
    assert.equal(result.status, "suspended");
    assert.equal(result.asOf, "2026-12-05");
    assert.equal(result.issues.length, 0);
  });
});

describe("variação da carteira", () => {
  const days = [
    { date: "2026-11-30", value: 100_000n, bought: 0n, sold: 0n },
    { date: "2026-12-10", value: 135_000n, bought: 25_000n, sold: 0n },
    { date: "2026-12-19", value: 141_000n, bought: 0n, sold: 0n },
  ];

  it("aporte externo de R$ 350 pelo extrato, compra de R$ 250 não é dinheiro novo de novo", () => {
    const v = explainMonth({ month: "2026-12", days, today: "2026-12-19", proventos: 671n, statementFlow: 35_000n, lastTradePriced: false })!;
    assert.equal(v.newMoney, "350.00");
    assert.equal(v.newMoneySource, "statement");
    assert.equal(v.bought, "250.00");
    // R$ 100 dos R$ 350 ficaram no caixa: 1.000 + 350 − 100 + 160 = 1.410.
    assert.equal(v.toCash, "100.00");
    assert.equal(v.market, "160.00");
    assert.equal(v.result, "166.71");
  });

  it("sem extrato, estima pelas operações e diz isso", () => {
    const v = explainMonth({ month: "2026-12", days, today: "2026-12-19", proventos: 0n, statementFlow: null, lastTradePriced: true })!;
    assert.equal(v.newMoney, "250.00");
    assert.equal(v.newMoneySource, "trades");
    assert.equal(v.partial, true);
  });

  it("linha de extrato: aporte, liquidação de compra e provento são coisas diferentes", () => {
    assert.equal(classifyLine({ description: "TED RECEBIDA BANCO X", amount: "350.00" }), "deposit");
    assert.equal(classifyLine({ description: "LIQUIDAÇÃO BOVESPA", amount: "-250.00" }), "trade");
    assert.equal(classifyLine({ description: "RENDIMENTOS XPML11", amount: "7.20" }), "income");
    assert.equal(classifyLine({ description: "PIX ENVIADO", amount: "-100.00" }), "withdrawal");
  });
});
