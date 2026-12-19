import { formatCurrency } from "./format.ts";
import type { InvestConferencia } from "@/types/domain";
import type { ConferenceIssue, CoverageItem } from "@/types/finance";

const shortDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

const RANK: Record<ConferenceIssue["severity"], number> = { blocking: 0, warning: 1, info: 2 };

export function byPriority(issues: ConferenceIssue[]): ConferenceIssue[] {
  return issues.filter((i) => i.status === "open").toSorted((a, b) => RANK[a.severity] - RANK[b.severity] || (a.createdAt < b.createdAt ? -1 : 1));
}

/**
 * A data da fonte, em uma linha: até quando cada conta foi conferida contra
 * um extrato. Conta sem extrato é dita assim, sem fingir conferência.
 */
export function coverageLine(coverage: CoverageItem[]): string {
  const withSource = coverage.filter((c) => c.coveredUntil);
  if (coverage.length === 0) return "Nenhuma conta na previsão.";
  if (withSource.length === 0) return "Nenhum extrato importado: a margem usa só o que foi lançado à mão.";
  const oldest = withSource.map((c) => c.coveredUntil!).sort()[0]!;
  const manual = coverage.length - withSource.length;
  const base =
    withSource.length === 1 ? `Conferido até ${shortDate(oldest)} (${withSource[0]!.label})` : `Conferido até ${shortDate(oldest)} em ${withSource.length} contas`;
  return manual > 0 ? `${base}; ${manual === 1 ? "1 conta lançada à mão" : `${manual} contas lançadas à mão`}.` : `${base}.`;
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1]!;
const nonZero = (value: string) => /[1-9]/.test(value);

/**
 * O mês em uma frase (REV05 p. 19): previsto, recebido com prova, o que falta
 * conferir e o que ainda vai cair. "Recebido" aqui é só o que um extrato ou
 * uma confirmação manual mostram, nunca a data do calendário.
 */
export function monthSentence(month: InvestConferencia["month"], hasStatement: boolean): string {
  const name = monthName(month.month);
  if (!nonZero(month.expected)) return `Nenhum provento previsto para ${name}.`;
  const parts = [`${name[0]!.toUpperCase()}${name.slice(1)} tem ${formatCurrency(month.expected)} previstos.`];
  parts.push(nonZero(month.confirmed) ? `${formatCurrency(month.confirmed)} já conferidos.` : "Nenhum crédito conferido ainda.");
  if (nonZero(month.upcoming)) {
    const days = month.upcomingDays.map(Number);
    const list = days.length === 1 ? `no dia ${days[0]}` : `nos dias ${days.slice(0, -1).join(", ")} e ${days.at(-1)}`;
    parts.push(`Restam ${formatCurrency(month.upcoming)} previstos ${list}.`);
  }
  if (nonZero(month.toCheck)) {
    parts.push(
      hasStatement
        ? `${formatCurrency(month.toCheck)} já passaram da data e ainda não batem com o extrato.`
        : `Para conferir ${formatCurrency(month.toCheck)} que já passaram da data, preciso do extrato da corretora.`,
    );
  }
  return parts.join(" ");
}

