import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { byPriority, coverageLine, monthSentence } from "./conferencia.ts";
import type { ConferenceIssue, CoverageItem } from "../types/finance.ts";

const cov = (label: string, coveredUntil: string | null): CoverageItem => ({ subject: label, label, sources: coveredUntil ? 1 : 0, coveredUntil, gaps: [], complete: false });

const issue = (id: string, severity: ConferenceIssue["severity"], createdAt: string, status: ConferenceIssue["status"] = "open") =>
  ({ id, severity, createdAt, status }) as ConferenceIssue;

describe("conferência no painel", () => {
  it("diz até quando foi conferido, pela conta mais atrasada", () => {
    assert.equal(coverageLine([cov("Nubank", "2026-12-15")]), "Conferido até 15/12 (Nubank).");
    assert.equal(coverageLine([cov("Nubank", "2026-12-15"), cov("Itaú", "2026-12-10"), cov("Carteira", null)]), "Conferido até 10/12 em 2 contas; 1 conta lançada à mão.");
    assert.match(coverageLine([cov("Carteira", null)]), /Nenhum extrato importado/);
  });

  it("ordena a fila pelo que muda a margem, depois pela mais antiga, e esconde as adiadas", () => {
    const list = [issue("a", "info", "2026-12-01"), issue("b", "blocking", "2026-12-03"), issue("c", "warning", "2026-12-02"), issue("d", "blocking", "2026-12-01", "deferred")];
    assert.deepEqual(byPriority(list).map((i) => i.id), ["b", "c", "a"]);
  });
});

describe("proventos do mês (p. 19)", () => {
  it("dezembro: R$ 14,42 previstos, R$ 6,71 conferidos, R$ 7,71 nos dias 23 e 29", () => {
    const text = monthSentence({ month: "2026-12", expected: "14.42", confirmed: "6.71", toCheck: "0.00", upcoming: "7.71", upcomingDays: ["23", "29"] }, true);
    assert.match(text, /^Dezembro tem R\$\s14,42 previstos\. R\$\s6,71 já conferidos\. Restam R\$\s7,71 previstos nos dias 23 e 29\.$/);
  });

  it("sem extrato, o que passou da data pede o extrato em vez de virar recebido", () => {
    const text = monthSentence({ month: "2026-12", expected: "7.20", confirmed: "0.00", toCheck: "7.20", upcoming: "0.00", upcomingDays: [] }, false);
    assert.match(text, /Nenhum crédito conferido ainda\. Para conferir R\$\s7,20 que já passaram da data, preciso do extrato da corretora\./);
  });
});
