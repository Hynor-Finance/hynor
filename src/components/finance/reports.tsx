"use client";

import { ArrowDown, ArrowUp, ClipboardCheck, TrendingUp } from "lucide-react";
import { useState } from "react";

import { MonthlyBars } from "@/components/finance/charts";
import { Badge, Money, centsOf, decimalOf, SECONDARY, Swatch, monthLabel, monthShort, monthStartOf, shiftMonth, today } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { useReports } from "@/hooks/finance-queries";
import { cn } from "@/lib/cn";
import type { Indicator, Reports } from "@/types/finance";

/** Nome e explicação de cada indicador da seção 12 da especificação. */
const INDICATOR: Record<string, { label: string; hint: string }> = {
  available: { label: "Saldo disponível", hint: "Soma das contas, menos valores bloqueados." },
  income: { label: "Receita do mês", hint: "Entradas recebidas, sem transferências nem resgates." },
  expense: { label: "Despesa do mês", hint: "Consumo do mês, já com as contas pendentes, as compras no cartão pela fatura e os juros de dívidas." },
  result: { label: "Resultado do mês", hint: "Receitas menos despesas." },
  cashVariation: { label: "Variação do caixa", hint: "Quanto o saldo das contas mudou no mês, aportes incluídos." },
  savingsRate: { label: "Taxa de poupança", hint: "Resultado sobre a receita." },
  investmentRate: { label: "Taxa de investimento", hint: "Aportes líquidos de resgates sobre a receita." },
  costOfLiving: { label: "Custo de vida médio", hint: "Média das despesas nos meses escolhidos em Perfil." },
  debtCommitment: { label: "Comprometimento com dívidas", hint: "Parcelas pagas sobre a receita." },
  activeIncomeShare: { label: "Dependência da renda ativa", hint: "Parte da receita que vem do trabalho." },
  reserveCoverage: { label: "Cobertura da reserva", hint: "Meses de despesas essenciais que a reserva paga." },
  fixedShare: { label: "Peso das despesas fixas", hint: "Despesas fixas sobre o total." },
  netWorth: { label: "Patrimônio líquido", hint: "Caixa menos faturas em aberto e saldo de dívidas." },
  netWorthGrowth: { label: "Crescimento do patrimônio", hint: "Contra o fim do mês anterior." },
  passiveIncome: { label: "Renda passiva", hint: "Receitas em categorias marcadas como passivas." },
  passiveCoverage: { label: "Cobertura por renda passiva", hint: "Renda passiva sobre a despesa do mês." },
};

const MONTHS_KEYS = new Set(["reserveCoverage"]);

function IndicatorValue({ item }: { item: Indicator }) {
  if (item.note) return <span className="text-text-muted text-14">—</span>;
  if (MONTHS_KEYS.has(item.key) && item.percent !== null)
    return (
      <span className="tabular-nums" data-sensitive>
        {item.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} {item.percent === 1 ? "mês" : "meses"}
      </span>
    );
  if (item.value !== null && item.percent !== null)
    return (
      <span className="flex flex-col">
        <Money value={item.value} signed="auto" />
        <Pct value={item.percent} className="text-13" />
      </span>
    );
  if (item.value !== null) return <Money value={item.value} tone={["result", "cashVariation"].includes(item.key)} />;
  if (item.percent !== null)
    return (
      <span className="tabular-nums" data-sensitive>
        {item.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
      </span>
    );
  return <span className="text-text-muted">—</span>;
}

/** Variação com seta e sinal juntos: a cor nunca fala sozinha (regra 5). */
function Pct({ value, className }: { value: number; className?: string }) {
  const up = value > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn("inline-flex items-center gap-0.5 tabular-nums", value === 0 ? "text-text-muted" : up ? "text-up" : "text-down", className)} data-sensitive>
      {value !== 0 && <Icon size={12} aria-hidden />}
      {up ? "+" : value < 0 ? "−" : ""}
      {Math.abs(value).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
    </span>
  );
}

function change(current: string, previous: string): number | null {
  const prev = centsOf(previous);
  if (prev <= 0n) return null;
  return Number(((centsOf(current) - prev) * 1000n) / prev) / 10;
}

function Indicators({ data }: { data: Reports }) {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
      {data.indicators.map((item) => {
        const meta = INDICATOR[item.key] ?? { label: item.key, hint: "" };
        return (
          <li key={item.key} title={item.note ?? meta.hint}>
            <p className="text-12 text-text-muted">{meta.label}</p>
            <div className="text-18 mt-0.5 font-semibold">
              <IndicatorValue item={item} />
            </div>
            <p className="text-12 text-text-muted mt-0.5">{item.note ?? meta.hint}</p>
          </li>
        );
      })}
    </ul>
  );
}

function Composition({ data }: { data: Reports }) {
  const t = data.totals;
  const p = data.previous;
  const rows: { label: string; now: string; before: string; dir: "in" | "out" }[] = [
    { label: "Receita ativa", now: t.activeIncome, before: p.activeIncome, dir: "in" },
    { label: "Renda passiva", now: t.passiveIncome, before: p.passiveIncome, dir: "in" },
    { label: "Despesas essenciais", now: t.essential, before: p.essential, dir: "out" },
    { label: "Despesas fixas", now: t.fixed, before: p.fixed, dir: "out" },
    { label: "Despesas variáveis", now: t.variable, before: p.variable, dir: "out" },
    { label: "Parcelas de dívidas", now: t.debtService, before: p.debtService, dir: "out" },
    { label: "Aportes", now: t.investedOut, before: p.investedOut, dir: "out" },
    { label: "Resgates", now: t.redeemed, before: p.redeemed, dir: "in" },
  ];
  return (
    <table className="text-13 w-full">
      <thead>
        <tr className="text-12 text-text-muted text-left">
          <th className="pb-2 font-normal">Composição</th>
          <th className="pb-2 text-right font-normal">{monthShort(data.month)}</th>
          <th className="pb-2 text-right font-normal">{monthShort(shiftMonth(data.month, -1))}</th>
          <th className="pb-2 text-right font-normal">Variação</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const c = change(row.now, row.before);
          return (
            <tr key={row.label} className="border-border border-t">
              <td className="py-2">{row.label}</td>
              <td className="py-2 text-right">
                <Money value={row.now} />
              </td>
              <td className="text-text-muted py-2 text-right">
                <Money value={row.before} />
              </td>
              <td className="py-2 text-right">{c === null ? <span className="text-text-muted">—</span> : <Pct value={c} />}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ReportsView() {
  const [month, setMonth] = useState(monthStartOf(today()));
  const query = useReports(month);
  const data = query.data;

  return (
    <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
      <Card className="flex flex-col gap-5 lg:col-span-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" className={SECONDARY} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mês anterior">
              ‹
            </button>
            <h2 className="text-16 min-w-[170px] text-center font-medium first-letter:uppercase">{monthLabel(month)}</h2>
            <button type="button" className={SECONDARY} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Próximo mês" disabled={month >= monthStartOf(today())}>
              ›
            </button>
          </div>
          {data && !data.complete && <Badge tone="warn">mês em andamento</Badge>}
        </div>
        {query.isPending ? (
          <Skeleton className="h-56 rounded-[20px]" />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : (
          <Indicators data={query.data} />
        )}
      </Card>

      <Card className="flex flex-col gap-4 lg:col-span-6">
        <h2 className="text-16 font-medium">Receitas e despesas · 12 meses</h2>
        {data ? (
          data.series.some((s) => /[1-9]/.test(s.income) || /[1-9]/.test(s.expense)) ? (
            <>
              <MonthlyBars series={data.series} title="Receitas e despesas por mês" height={260} />
              <ul className="text-12 text-text-muted flex gap-4">
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="bg-up inline-block size-2 rounded-full" /> Receitas
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="bg-series-7 inline-block size-2 rounded-full" /> Despesas
                </li>
              </ul>
            </>
          ) : (
            <EmptyState icon={TrendingUp} title="Sem histórico ainda" description="Com lançamentos de alguns meses, a evolução aparece aqui." />
          )
        ) : (
          <Skeleton className="h-64 rounded-[20px]" />
        )}
      </Card>

      <Card className="flex flex-col gap-4 lg:col-span-4">
        <h2 className="text-16 font-medium">Patrimônio líquido</h2>
        {data ? (
          <dl className="text-14 flex flex-col gap-2">
            <div className="flex justify-between">
              <dt className="text-text-muted">Caixa nas contas</dt>
              <dd>
                <Money value={data.netWorth.cash} tone />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-text-muted">Faturas e parcelas no cartão</dt>
              <dd>
                <Money value={data.netWorth.cardDebt} signed="out" />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-text-muted">Saldo de dívidas</dt>
              <dd>
                <Money value={data.netWorth.loans} signed="out" />
              </dd>
            </div>
            <div className="border-border text-16 flex justify-between border-t pt-2 font-semibold">
              <dt>Patrimônio líquido</dt>
              <dd>
                <Money value={data.netWorth.net} tone />
              </dd>
            </div>
            <p className="text-12 text-text-muted">Investimentos entram quando o painel se conectar ao Hynor Investimentos.</p>
          </dl>
        ) : (
          <Skeleton className="h-40 rounded-[20px]" />
        )}
      </Card>

      <Card className="flex flex-col gap-4 lg:col-span-5">
        <h2 className="text-16 font-medium">Gastos por categoria</h2>
        {!data ? (
          <Skeleton className="h-48 rounded-[20px]" />
        ) : data.categories.length === 0 ? (
          <p className="text-13 text-text-muted">Sem despesas neste mês.</p>
        ) : (
          <ul className="flex flex-col">
            {data.categories.map((c) => {
              const delta = c.previous !== undefined ? change(c.total, c.previous) : null;
              return (
                <li key={c.categoryId ?? "none"} className="border-border text-13 flex items-center gap-3 border-t py-2 first:border-t-0">
                  <Swatch color={c.color} />
                  <span className="min-w-0 flex-1 truncate">{c.categoryName}</span>
                  {delta !== null && <Pct value={delta} className="text-12" />}
                  <Money value={c.total} className="w-28 text-right" />
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="gap-gutter flex flex-col lg:col-span-5">
        <Card className="flex flex-col gap-4">
          <h2 className="text-16 font-medium">Comparado ao mês anterior</h2>
          {data ? <Composition data={data} /> : <Skeleton className="h-48 rounded-[20px]" />}
          {data && data.increases.length > 0 && (
            <p className="text-13 text-warn">Subiram mais de 20%: {data.increases.map((c) => c.categoryName).join(", ")}.</p>
          )}
        </Card>

        {data && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-16 flex items-center gap-2 font-medium">
              <ClipboardCheck size={18} aria-hidden /> Fechamento do mês
            </h2>
            <ul className="text-13 flex flex-col gap-2">
              <li>
                Resultado: <Money value={decimalOf(centsOf(data.totals.income) - centsOf(data.totals.expense))} signed="auto" />
                {" "}· média de despesa dos últimos 3 meses <Money value={data.averageExpense} />
              </li>
              <li>
                Compromissos em {monthLabel(data.closing.nextMonth)}: <Money value={data.closing.commitments} /> em {data.closing.commitmentsCount} item(ns)
              </li>
              <li className={data.closing.uncategorized > 0 ? "text-warn" : "text-text-muted"}>
                {data.closing.uncategorized > 0 ? `${data.closing.uncategorized} lançamento(s) sem categoria — categorize em Lançamentos.` : "Todos os lançamentos têm categoria."}
              </li>
              <li className={data.closing.unreconciled > 0 ? "text-warn" : "text-text-muted"}>
                {data.closing.unreconciled > 0 ? `${data.closing.unreconciled} conta(s) sem conciliação neste mês.` : "Contas conciliadas."}
              </li>
              {data.closing.goals.length > 0 && (
                <li className="text-text-muted">
                  Metas:{" "}
                  {data.closing.goals.map((g) => `${g.name} ${g.percent !== null ? `${Math.round(g.percent)}%` : "—"}`).join(" · ")}
                </li>
              )}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
