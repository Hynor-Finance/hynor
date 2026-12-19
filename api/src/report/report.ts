/**
 * The monthly report (REV05 p. 27), built only from numbers the Hynor already
 * validated: closings, conferência counts, proventos and the aporte. No model
 * writes it. Pure, for the tests; `report.service.ts` gathers the inputs.
 *
 * Not here on purpose: the "tempo estimado poupado" of p. 27. The PDF calls
 * that method illustrative, and a time saving nobody measured is not a fact.
 */

import type { Fact } from "../assistant/guard.ts";

export type Day = string;

export type ReportInput = {
  /** `2026-12`. */
  period: string;
  today: Day;
  /** The Finanças closing of the period, when there is one. */
  closing: { status: "preview" | "closed"; cutoff: Day; version: number; totals: Record<string, string> } | null;
  scope: { accounts: number; cards: number; wallet: boolean; brokers: number };
  /** Movements of the month the conferência looked at, and how each one was settled. */
  work: {
    reviewed: number;
    linkedAutomatic: number;
    linkedByUser: number;
    resolvedByHynor: number;
    resolvedByUser: number;
  };
  credits: { confirmed: number; expected: number; toCheck: number; confirmedAmount: string } | null;
  aporte: { confirmed: string; goal: string | null } | null;
  /** Open issues, already in priority order. */
  open: { title: string; detail: string; severity: "blocking" | "warning" | "info"; module: string }[];
};

export type MonthlyReport = {
  period: string;
  status: "preview" | "closed";
  title: string;
  cutoff: Day;
  scope: string;
  pending: string | null;
  figures: { label: string; value: string; unit: "brl" | "percent" }[];
  work: { title: string; text: string }[];
  nextAction: { title: string; detail: string } | null;
  note: string;
};

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const FEM = ["nenhuma", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
const MASC = ["nenhum", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];

function counted(n: number, singular: string, plural: string, feminine: boolean): string {
  const word = n <= 10 ? (feminine ? FEM : MASC)[n]! : String(n);
  return `${word} ${n <= 1 ? singular : plural}`;
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const br = (day: Day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function cents(decimal: string): bigint {
  const negative = decimal.startsWith("-");
  const [whole = "0", fraction = ""] = decimal.replace("-", "").split(".");
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  return negative ? -value : value;
}

function brl(decimal: string): string {
  const value = cents(decimal);
  const abs = value < 0n ? -value : value;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${value < 0n ? "-" : ""}R$ ${whole},${String(abs % 100n).padStart(2, "0")}`;
}

function money(units: bigint): string {
  const abs = units < 0n ? -units : units;
  return `${units < 0n ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

export function buildReport(input: ReportInput): MonthlyReport {
  const monthName = MONTHS[Number(input.period.slice(5, 7)) - 1]!;
  const status = input.closing?.status ?? "preview";
  const cutoff = input.closing?.cutoff ?? input.today;

  const pieces = [
    input.scope.accounts > 0 ? counted(input.scope.accounts, "conta", "contas", true) : null,
    input.scope.cards > 0 ? counted(input.scope.cards, "cartão", "cartões", false) : null,
    input.scope.wallet ? "uma carteira" : null,
    input.scope.brokers > 0 ? counted(input.scope.brokers, "extrato de corretora", "extratos de corretora", false) : null,
  ].filter((p): p is string => p !== null);
  const sources = input.scope.accounts + input.scope.cards + (input.scope.wallet ? 1 : 0) + input.scope.brokers;
  const scope = sources === 0 ? "Nenhuma fonte entrou neste resumo ainda." : `${cap(list(pieces))} ${sources === 1 ? "entrou" : "entraram"} neste resumo.`;

  const top = input.open[0];
  const pending =
    input.open.length === 0
      ? null
      : `${input.open.length === 1 ? "Ainda falta revisar uma pendência" : `Ainda faltam revisar ${input.open.length} pendências`}. A mais importante: ${top!.title}. ${status === "preview" ? "Os números abaixo podem mudar quando ela for resolvida." : ""}`.trim();

  const figures: MonthlyReport["figures"] = [];
  const totals = input.closing?.totals;
  if (totals) {
    if (totals.receitas) figures.push({ label: "Receitas", value: totals.receitas, unit: "brl" });
    if (totals.despesas) figures.push({ label: "Despesas", value: totals.despesas, unit: "brl" });
    if (totals.resultado) figures.push({ label: "Resultado", value: totals.resultado, unit: "brl" });
  }
  if (input.credits && input.credits.confirmed > 0) figures.push({ label: "Proventos conferidos", value: input.credits.confirmedAmount, unit: "brl" });
  if (input.aporte) figures.push({ label: "Aporte confirmado", value: input.aporte.confirmed, unit: "brl" });

  const work: MonthlyReport["work"] = [];
  const w = input.work;
  if (w.reviewed > 0) {
    const linked = w.linkedAutomatic + w.linkedByUser;
    work.push({
      title: "Conferência de contas",
      text:
        `${cap(counted(w.reviewed, "lançamento revisado", "lançamentos revisados", false))}. ` +
        (linked === 0
          ? "Nenhum precisou de vínculo com previsão."
          : `${cap(counted(w.linkedAutomatic, "vínculo feito pelas regras", "vínculos feitos pelas regras", false))} e ${counted(w.linkedByUser, "confirmado por você", "confirmados por você", false)}.`),
    });
  }
  if (w.resolvedByHynor + w.resolvedByUser > 0) {
    work.push({
      title: "Pendências",
      text: `${cap(counted(w.resolvedByUser, "resolvida por você", "resolvidas por você", true))}; ${counted(w.resolvedByHynor, "encerrada", "encerradas", true)} pela Hynor quando o dado que faltava chegou. ${input.open.length === 0 ? "Nenhuma aberta." : `${cap(counted(input.open.length, "segue aberta", "seguem abertas", true))}.`}`,
    });
  }
  if (input.credits || input.aporte) {
    const parts: string[] = [];
    if (input.credits) {
      parts.push(
        input.credits.expected === 0
          ? "Nenhum provento previsto no mês."
          : `${cap(counted(input.credits.confirmed, "crédito conferido", "créditos conferidos", false))} de ${input.credits.expected} ${input.credits.expected === 1 ? "previsto" : "previstos"}${input.credits.toCheck > 0 ? `; ${counted(input.credits.toCheck, "segue", "seguem", false)} sem prova no extrato` : ""}.`,
      );
    }
    if (input.aporte) {
      if (input.aporte.goal) {
        const goal = cents(input.aporte.goal);
        const confirmed = cents(input.aporte.confirmed);
        const share = goal > 0n ? Number((confirmed * 1000n) / goal) / 10 : 0;
        const rest = goal - confirmed;
        figures.push({ label: "Meta de aporte", value: input.aporte.goal, unit: "brl" });
        figures.push({ label: "Da meta de aporte", value: String(share), unit: "percent" });
        parts.push(
          `O aporte externo de ${brl(input.aporte.confirmed)} representa ${String(share).replace(".", ",")}% da meta de ${brl(input.aporte.goal)}.${rest > 0n ? ` Restam ${brl(money(rest))}.` : ""}`,
        );
        if (rest > 0n) figures.push({ label: "Falta para a meta", value: money(rest), unit: "brl" });
      } else {
        parts.push(`Aporte externo confirmado de ${brl(input.aporte.confirmed)}.`);
      }
    }
    work.push({ title: "Proventos e aportes", text: parts.join(" ") });
  }

  return {
    period: input.period,
    status,
    title: `${status === "closed" ? "Fechamento" : "Prévia"} de ${monthName}`,
    cutoff,
    scope,
    pending,
    figures,
    work,
    nextAction: top ? { title: top.title, detail: top.detail } : null,
    note:
      status === "closed"
        ? `Fechado com tudo conferido até ${br(cutoff)}. Se um extrato novo mudar algum número, sai uma nova versão e a anterior continua no histórico.`
        : `Prévia: conferido até ${br(cutoff)}. Vira fechamento quando todas as fontes cobrirem o mês e nada que mude o resultado estiver aberto.`,
  };
}

/** The report's numbers as facts: the assistant may only repeat these. */
export function reportFacts(report: MonthlyReport): Fact[] {
  return report.figures.map((f, i) => ({ key: `relatorio.${i}`, label: f.label, value: f.value, unit: f.unit }));
}

/** Plain-text version for the e-mail; the same sentences as the page. */
export function reportText(report: MonthlyReport, appUrl: string): string {
  const lines = [
    `${report.title} · conferido até ${br(report.cutoff)}`,
    "",
    report.scope,
    ...(report.pending ? [report.pending] : []),
    "",
    ...report.figures.map((f) => `${f.label}: ${f.unit === "brl" ? brl(f.value) : `${f.value.replace(".", ",")}%`}`),
    "",
    ...report.work.flatMap((w) => [`${w.title}: ${w.text}`]),
    ...(report.nextAction ? ["", `Próxima ação: ${report.nextAction.title}`] : []),
    "",
    report.note,
    "",
    `Abrir na Hynor: ${appUrl}/relatorio`,
  ];
  return lines.join("\n");
}
