import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkText } from "../assistant/guard.ts";
import { buildReport, reportFacts, reportText, type ReportInput } from "./report.ts";

// p. 27: duas contas, um cartão e uma carteira; uma cobrança em revisão;
// 120 lançamentos, 114 pelas regras e 6 por você; quatro créditos; aporte de R$ 350 de R$ 500.
const input: ReportInput = {
  period: "2027-01",
  today: "2027-01-31",
  closing: { status: "preview", cutoff: "2027-01-31", version: 1, totals: { receitas: "8000.00", despesas: "5200.00", resultado: "2800.00" } },
  scope: { accounts: 2, cards: 1, wallet: true, brokers: 0 },
  work: { reviewed: 120, linkedAutomatic: 114, linkedByUser: 6, resolvedByHynor: 1, resolvedByUser: 1 },
  credits: { confirmed: 4, expected: 4, toCheck: 0, confirmedAmount: "61.20" },
  aporte: { confirmed: "350.00", goal: "500.00" },
  open: [{ title: "Cobrança de R$ 49,90 parecida com outra", detail: "Compare os dois registros.", severity: "warning", module: "financas" }],
};

describe("relatório mensal (p. 27)", () => {
  const report = buildReport(input);

  it("cabeçalho, escopo e pendência", () => {
    assert.equal(report.title, "Prévia de janeiro");
    assert.equal(report.scope, "Duas contas, um cartão e uma carteira entraram neste resumo.");
    assert.match(report.pending!, /^Ainda falta revisar uma pendência\. A mais importante: Cobrança de R\$ 49,90/);
  });

  it("trabalho realizado com os números da página", () => {
    const work = Object.fromEntries(report.work.map((w) => [w.title, w.text]));
    assert.match(work["Conferência de contas"]!, /^120 lançamentos revisados\. 114 vínculos feitos pelas regras e seis confirmados por você\.$/);
    assert.match(work["Proventos e aportes"]!, /Quatro créditos conferidos de 4 previstos\. O aporte externo de R\$ 350,00 representa 70% da meta de R\$ 500,00\. Restam R\$ 150,00\./);
  });

  it("próxima ação é a pendência mais importante", () => {
    assert.equal(report.nextAction?.title, "Cobrança de R$ 49,90 parecida com outra");
  });

  it("sem fechamento: prévia com a data de hoje", () => {
    const r = buildReport({ ...input, closing: null, open: [] });
    assert.equal(r.status, "preview");
    assert.equal(r.pending, null);
    assert.equal(r.nextAction, null);
  });

  it("o texto do e-mail só traz números do relatório", () => {
    const text = reportText({ ...report, pending: null, nextAction: null }, "https://app.usehynor.com");
    assert.deepEqual(checkText(text.replace(/conferido até \S+/g, ""), reportFacts(report)), { ok: true });
  });
});
