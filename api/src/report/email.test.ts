import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { reportHtml } from "./email.ts";
import type { MonthlyReport } from "./report.ts";

const report: MonthlyReport = {
  period: "2026-11",
  status: "preview",
  title: "Prévia de novembro",
  cutoff: "2026-12-19",
  scope: "Uma conta e um cartão entraram neste resumo.",
  pending: "Ainda falta revisar uma pendência. A mais importante: Pix <script>alert(1)</script>.",
  figures: [
    { label: "Resultado", value: "-120.50", unit: "brl" },
    { label: "Aporte confirmado", value: "1350.00", unit: "brl" },
    { label: "Da meta de aporte", value: "70", unit: "percent" },
  ],
  work: [{ title: "Conferência de contas", text: "Doze lançamentos revisados." }],
  nextAction: { title: "Pix sem par", detail: "Confirme a origem." },
  note: "Prévia: conferido até 19/12.",
};

describe("E-mail do relatório em HTML", () => {
  const html = reportHtml(report, "https://app.usehynor.com");

  it("traz os mesmos números da versão em texto, no formato brasileiro", () => {
    assert.match(html, /-R\$ 120,50/);
    assert.match(html, /R\$ 1\.350,00/);
    assert.match(html, /70%/);
    assert.match(html, /Prévia de novembro/);
  });

  it("escapa o que vem de lançamentos e pendências", () => {
    assert.ok(!html.includes("<script>"));
    assert.match(html, /&lt;script&gt;/);
  });

  it("leva ao relatório e explica como parar de receber", () => {
    assert.match(html, /href="https:\/\/app\.usehynor\.com\/relatorio"/);
    assert.match(html, /Autorizações/);
  });

  it("sem números conferidos, mostra o que fazer em vez de uma grade vazia", () => {
    const empty = reportHtml({ ...report, figures: [], work: [], pending: null, nextAction: null }, "https://app.usehynor.com");
    assert.match(empty, /Ainda não há números conferidos/);
  });
});
