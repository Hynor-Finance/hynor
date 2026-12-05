"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { errorMessage } from "@/components/auth/form";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useIncomeTax } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { declarationCsv, incomeTaxCsv } from "@/lib/csv-export";
import { formatCurrency, formatSignedCurrency } from "@/lib/format";
import type { IncomeLine, IncomeTaxMonth, IncomeTaxReport } from "@/types/domain";

const HEAD = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";
const CELL = "text-14 py-3 pl-4 text-right whitespace-nowrap tabular-nums";
const CHIP = "text-13 h-9 rounded-full border px-3.5 font-medium tabular-nums transition-colors";
const CHIP_ON = "border-text bg-text text-bg";
const CHIP_OFF = "border-border bg-surface-sunken text-text-muted hover:text-text hover:border-focus";
const BUTTON =
  "text-13 border-border bg-surface-sunken hover:border-focus press flex h-9 items-center gap-2 rounded-full border px-3.5 font-medium";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`;
const brDate = (date: string) => date.split("-").reverse().join("/");
const zero = (value: string) => /^-?0\.00$/.test(value);
/** Soma exata de valores em texto decimal: dinheiro não passa por float. */
function add(...values: string[]): string {
  const cents = values.reduce((total, value) => {
    const negative = value.startsWith("-");
    const [whole = "0", fraction = ""] = value.replace("-", "").split(".");
    const units = BigInt(whole + fraction.padEnd(2, "0").slice(0, 2));
    return total + (negative ? -units : units);
  }, 0n);
  const sign = cents < 0n ? "-" : "";
  const absolute = (cents < 0n ? -cents : cents).toString().padStart(3, "0");
  return `${sign}${absolute.slice(0, -2)}.${absolute.slice(-2)}`;
}

/** Resultado com sinal; zero é traço, para a linha respirar. */
const result = (value: string) => (zero(value) ? "—" : formatSignedCurrency(value));

/** Mês sem venda, sem imposto e sem saldo é ruído na tabela. */
const relevant = (m: IncomeTaxMonth) =>
  [m.sharesSales, m.commonResult, m.fiiResult, m.daytradeResult, m.cryptoSales, m.tax, m.carried].some((value) => !zero(value));

function save(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Imposto de renda: a apuração mensal de renda variável e o que vai para a
 * declaração anual, calculados pela API a partir dos lançamentos.
 *
 * É estimativa e diz isso: as notas de corretagem e os informes de
 * rendimentos são a fonte oficial. O painel só faz a conta que a pessoa
 * faria na planilha.
 */
export function IncomeTax({ className }: { className?: string }) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const report = useIncomeTax(year);

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-16 font-medium">Imposto de renda</h2>
          <p className="text-13 text-text-muted mt-1 max-w-[70ch]">
            Apuração mensal de bolsa e cripto, DARFs e o que declarar. Estimativa a partir dos seus lançamentos: confira com as
            notas de corretagem e os informes.
          </p>
        </div>
        {report.data && report.data.years.length > 1 && (
          <div role="group" aria-label="Ano" className="flex flex-wrap gap-2">
            {report.data.years.slice(0, 6).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === year}
                onClick={() => setYear(option)}
                className={cn(CHIP, option === year ? CHIP_ON : CHIP_OFF)}
              >
                {option}
              </button>
            ))}
          </div>
        )}
      </div>

      {report.isPending ? (
        <div className="mt-6 grid gap-4">
          <Skeleton className="h-20 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      ) : report.isError ? (
        <p role="alert" className="text-13 text-down mt-6">
          Não foi possível calcular o imposto. {errorMessage(report.error)}
        </p>
      ) : (
        <Body report={report.data} />
      )}
    </Card>
  );
}

function Body({ report }: { report: IncomeTaxReport }) {
  const months = report.months.filter(relevant);
  const losses = [
    { label: "ações, ETF e BDR", value: report.losses.common },
    { label: "FII", value: report.losses.fii },
    { label: "day trade", value: report.losses.daytrade },
  ].filter((item) => !zero(item.value));

  return (
    <>
      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label={`IR devido em ${report.year}`} value={formatCurrency(report.totals.tax)} />
        <Stat label="DARFs emitidos" value={formatCurrency(report.totals.darf)} />
        <Stat
          label="Prejuízo a compensar"
          value={losses.length ? formatCurrency(add(...losses.map((item) => item.value))) : "—"}
          note={losses.map((item) => `${formatCurrency(item.value)} em ${item.label}`).join(" · ") || undefined}
        />
      </dl>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-14 font-medium">Apuração mensal</h3>
          <button type="button" className={BUTTON} onClick={() => save(`imposto-mensal-${report.year}.csv`, incomeTaxCsv(report.months))}>
            <Download size={14} strokeWidth={2} aria-hidden />
            Baixar CSV
          </button>
        </div>
        {months.length === 0 ? (
          <p className="text-13 text-text-muted mt-3">Nenhuma venda de bolsa ou cripto em {report.year}.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <caption className="sr-only">Apuração mensal de {report.year}</caption>
              <thead>
                <tr className="border-border border-b">
                  <th scope="col" className="text-12 text-text-muted py-2 font-normal">
                    Mês
                  </th>
                  <th scope="col" className={HEAD}>
                    Vendas de ações
                  </th>
                  <th scope="col" className={HEAD}>
                    Ações, ETF, BDR
                  </th>
                  <th scope="col" className={HEAD}>
                    FII
                  </th>
                  <th scope="col" className={HEAD}>
                    Day trade
                  </th>
                  <th scope="col" className={HEAD}>
                    Cripto
                  </th>
                  <th scope="col" className={HEAD}>
                    IR devido
                  </th>
                  <th scope="col" className={HEAD}>
                    DARF
                  </th>
                  <th scope="col" className={HEAD}>
                    Vencimento
                  </th>
                </tr>
              </thead>
              <tbody data-sensitive>
                {months.map((m) => {
                  const darf = add(m.darf, m.darfCrypto);
                  const common = add(m.sharesResult, m.commonResult);
                  return (
                    <tr key={m.month} className="border-border border-b last:border-b-0">
                      <th scope="row" className="text-14 py-3 font-medium whitespace-nowrap tabular-nums">
                        {monthLabel(m.month)}
                      </th>
                      <td className={CELL}>
                        {zero(m.sharesSales) ? "—" : formatCurrency(m.sharesSales)}
                        {m.sharesExempt && <span className="text-12 text-text-muted ml-1.5">isento</span>}
                      </td>
                      <td className={CELL}>{result(common)}</td>
                      <td className={CELL}>{result(m.fiiResult)}</td>
                      <td className={CELL}>{result(m.daytradeResult)}</td>
                      <td className={CELL}>{result(m.cryptoResult)}</td>
                      <td className={CELL}>{zero(m.tax) ? "—" : formatCurrency(m.tax)}</td>
                      <td className={cn(CELL, "font-medium")}>
                        {!zero(darf) ? formatCurrency(darf) : zero(m.carried) ? "—" : "abaixo de R$ 10"}
                      </td>
                      <td className={CELL}>{!zero(darf) ? brDate(m.due) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-12 text-text-muted mt-3 max-w-[90ch]">
          Código 6015 para bolsa e 4600 para cripto. O IRRF de 0,005% das vendas e 1% do day trade já está descontado. O
          vencimento é o último dia útil do mês seguinte, sem contar feriados.
        </p>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-14 font-medium">Bens e direitos em 31/12/{report.year}</h3>
          <button
            type="button"
            className={BUTTON}
            disabled={report.assets.length === 0}
            onClick={() => save(`bens-e-direitos-${report.year}.csv`, declarationCsv(report.assets, report.year))}
          >
            <Download size={14} strokeWidth={2} aria-hidden />
            Baixar CSV
          </button>
        </div>
        {report.assets.length === 0 ? (
          <p className="text-13 text-text-muted mt-3">Nada na carteira em 31/12 de {report.year - 1} nem de {report.year}.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">Bens e direitos de {report.year}, pelo custo de aquisição</caption>
              <thead>
                <tr className="border-border border-b">
                  <th scope="col" className="text-12 text-text-muted py-2 font-normal">
                    Código
                  </th>
                  <th scope="col" className="text-12 text-text-muted py-2 pl-4 font-normal">
                    Discriminação
                  </th>
                  <th scope="col" className={HEAD}>
                    31/12/{report.year - 1}
                  </th>
                  <th scope="col" className={HEAD}>
                    31/12/{report.year}
                  </th>
                </tr>
              </thead>
              <tbody data-sensitive>
                {report.assets.map((asset) => (
                  <tr key={asset.symbol} className="border-border border-b align-top last:border-b-0">
                    <td className="text-14 py-3 whitespace-nowrap tabular-nums">
                      {asset.code ?? <span className="text-text-muted">conferir</span>}
                      {asset.abroad && <span className="text-12 text-text-muted block">exterior</span>}
                    </td>
                    <td className="text-13 py-3 pl-4">
                      <span className="text-14 block font-medium">{asset.symbol}</span>
                      <span className="text-text-muted">{asset.description}</span>
                    </td>
                    <td className={CELL}>{formatCurrency(asset.previous)}</td>
                    <td className={CELL}>{formatCurrency(asset.current)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-12 text-text-muted mt-3 max-w-[90ch]">
          Pelo custo de aquisição, taxas incluídas, nunca pelo valor de mercado. Sem código quando ele depende do fundo ou do
          produto: confira no programa da Receita. O CNPJ da fonte vem do informe da corretora.
        </p>
      </section>

      <section className="mt-8 grid gap-4 lg:grid-cols-3">
        <IncomeList title="Rendimentos isentos" lines={report.income.exempt} />
        <IncomeList title="Tributação exclusiva" lines={report.income.exclusive} />
        <div className="border-border bg-surface-sunken rounded-card border p-4">
          <h3 className="text-14 font-medium">Exterior (apuração anual)</h3>
          {zero(report.abroad.gains) && zero(report.abroad.dividends) ? (
            <p className="text-13 text-text-muted mt-2">Nenhuma venda ou dividendo no exterior em {report.year}.</p>
          ) : (
            <dl className="text-13 mt-3 grid gap-2" data-sensitive>
              <Row label="Ganho nas vendas" value={formatSignedCurrency(report.abroad.gains)} />
              <Row label="Dividendos (bruto)" value={formatCurrency(report.abroad.dividends)} />
              <Row label="Retido lá fora" value={formatCurrency(report.abroad.withheld)} />
              {!zero(report.abroad.lossCarried) && <Row label="Prejuízo de anos anteriores" value={formatCurrency(report.abroad.lossCarried)} />}
              <Row label="IR estimado (15%)" value={formatCurrency(report.abroad.tax)} strong />
            </dl>
          )}
          <p className="text-12 text-text-muted mt-3">Lei 14.754/2023: pago na declaração, com crédito do imposto retido lá fora.</p>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-border bg-surface-sunken rounded-card border p-4">
      <dt className="text-13 text-text-muted">{label}</dt>
      <dd className="text-22 mt-1 font-medium tabular-nums" data-sensitive>
        {value}
      </dd>
      {note && (
        <dd className="text-12 text-text-muted mt-1 tabular-nums" data-sensitive>
          {note}
        </dd>
      )}
    </div>
  );
}

function IncomeList({ title, lines }: { title: string; lines: IncomeLine[] }) {
  return (
    <div className="border-border bg-surface-sunken rounded-card border p-4">
      <h3 className="text-14 font-medium">{title}</h3>
      {lines.length === 0 ? (
        <p className="text-13 text-text-muted mt-2">Nada neste ano.</p>
      ) : (
        <dl className="text-13 mt-3 grid gap-2" data-sensitive>
          {lines.map((line) => (
            <Row key={line.label} label={line.code ? `${line.code} · ${line.label}` : line.label} value={formatCurrency(line.amount)} />
          ))}
        </dl>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-text-muted">{label}</dt>
      <dd className={cn("tabular-nums whitespace-nowrap", strong && "text-text font-medium")}>{value}</dd>
    </div>
  );
}
