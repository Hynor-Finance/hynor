"use client";

import { ArrowDown, ArrowUp, CalendarClock, PiggyBank, ReceiptText, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FlowHistoryChart } from "@/components/finance/charts";
import { Badge, Bar, KindIcon, Money, PRIMARY, Swatch, brDate, centsOf, decimalOf, directionOf, monthLabel, monthShort, monthStartOf, percentOf, shortDate, today } from "@/components/finance/kit";
import { TransactionModal } from "@/components/finance/TransactionModal";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useOverview, useReports } from "@/hooks/finance-queries";
import { cn } from "@/lib/cn";
import type { CapacityBreakdown, Overview, Transaction } from "@/types/finance";

function Lines({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-9 rounded-full" />
      ))}
    </div>
  );
}

/** Variação contra o mês anterior: seta e sinal junto da cor (regra 5). */
function Change({ current, previous, inverse }: { current: string; previous: string; inverse?: boolean }) {
  const a = Number(current);
  const b = Number(previous);
  if (b <= 0) return <span className="text-12 text-text-muted">Sem mês anterior para comparar</span>;
  const pct = ((a - b) / b) * 100;
  const up = pct > 0;
  const good = inverse ? !up : up;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn("text-12 inline-flex items-center gap-1 tabular-nums", pct === 0 ? "text-text-muted" : good ? "text-up" : "text-down")} data-sensitive>
      {pct !== 0 && <Icon size={12} strokeWidth={2.5} aria-hidden />}
      {up ? "+" : pct < 0 ? "−" : ""}
      {Math.abs(pct).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs. mês anterior
    </span>
  );
}

export function Kpis({ className }: { className?: string }) {
  const query = useOverview();
  const data = query.data;
  const tiles: { label: string; render: (d: Overview) => React.ReactNode; sub?: (d: Overview) => React.ReactNode }[] = [
    { label: "Saldo disponível", render: (d) => <Money value={d.available} tone />, sub: () => <span className="text-12 text-text-muted">Contas da previsão, sem bloqueios nem limite</span> },
    { label: "Receitas do mês", render: (d) => <Money value={d.income} />, sub: (d) => <Change current={d.income} previous={d.previous.income} /> },
    { label: "Despesas do mês", render: (d) => <Money value={d.expense} />, sub: (d) => <Change current={d.expense} previous={d.previous.expense} inverse /> },
    {
      label: "Resultado do mês",
      render: (d) => <Money value={d.result} signed="auto" />,
      sub: (d) => (
        <span className="text-12 text-text-muted">
          {Number(d.income) > 0 ? `Poupança de ${((Number(d.result) / Number(d.income)) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% da receita` : "Sem receita recebida ainda"}
        </span>
      ),
    },
  ];
  return (
    <div className={cn("gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {tiles.map((tile) => (
        <Card key={tile.label} className="flex min-h-[132px] flex-col justify-between gap-3">
          <h2 className="text-13 text-text-muted font-medium">{tile.label}</h2>
          {data ? <p className="text-26 font-semibold">{tile.render(data)}</p> : <Skeleton className="h-8 w-40 rounded-full" />}
          {data && tile.sub ? tile.sub(data) : <span className="h-4" />}
        </Card>
      ))}
    </div>
  );
}

/** A tabela do exemplo da especificação (seção 11): cada parcela da conta, à vista. */
export function CapacityTable({ data }: { data: CapacityBreakdown }) {
  const rows: [string, string, boolean][] = [
    ["Saldo disponível hoje", data.availableToday, false],
    ...(Number(data.expectedIncome) > 0 ? ([["Receitas previstas até a data", data.expectedIncome, false]] as [string, string, boolean][]) : []),
    ["Despesas pendentes e compromissos", data.pendingExpenses, true],
    ["Faturas ainda não pagas", data.invoices, true],
    ...(Number(data.scheduledInvestments) > 0 ? ([["Aportes já programados", data.scheduledInvestments, true]] as [string, string, boolean][]) : []),
    ["Saldo mínimo protegido", data.protectedMinimum, true],
  ];
  return (
    <dl className="text-13 flex flex-col gap-2">
      {rows.map(([label, value, minus]) => (
        <div key={label} className="flex items-center justify-between gap-4">
          <dt className="text-text-muted">{label}</dt>
          <dd>
            <Money value={value} signed={minus ? "out" : undefined} tone={false} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CapacityCard({ className }: { className?: string }) {
  const query = useOverview();
  const [scenario, setScenario] = useState<"without" | "with">("without");
  return (
    <Widget title="Livre para investir" query={query} className={className} skeleton={<Lines count={6} />} action={<WidgetLink href="/financas/fluxo">Detalhes</WidgetLink>}>
      {(data) => {
        const cap = scenario === "with" ? data.capacity.withIncome : data.capacity.withoutIncome;
        return (
          <div className="flex flex-1 flex-col gap-4">
            <SegmentedControl
              label="Cenário"
              options={[
                { value: "without", label: "Sem novas entradas" },
                { value: "with", label: "Com receitas previstas" },
              ]}
              value={scenario}
              onChange={setScenario}
            />
            <div>
              <p className="text-34 font-semibold">
                <Money value={cap.capacity} />
              </p>
              <p className="text-13 text-text-muted mt-1">
                até {brDate(cap.horizon)}, sem deixar nenhum dia abaixo do mínimo protegido.
              </p>
              {cap.deficit && (
                <p className="text-13 text-down mt-2" data-sensitive>
                  Faltam <Money value={cap.deficit.amount} tone={false} /> em {brDate(cap.deficit.date)}.
                </p>
              )}
            </div>
            <CapacityTable data={cap} />
            <div className="border-border mt-auto flex flex-wrap items-baseline justify-between gap-2 border-t pt-3">
              <span className="text-13 text-text-muted">Livre para gastar</span>
              <span className="text-14 font-medium">
                <Money value={data.spending.free} />
                {data.spending.dailyAllowance && (
                  <span className="text-12 text-text-muted ms-2 font-normal">
                    · <Money value={data.spending.dailyAllowance} tone={false} />/dia por {data.spending.daysLeft} dias
                  </span>
                )}
              </span>
              <p className="text-12 text-text-muted basis-full">Gastar e investir saem da mesma base: um aporte reduz o que sobra para gastar.</p>
            </div>
          </div>
        );
      }}
    </Widget>
  );
}

type Range = "6" | "12";

/**
 * Fluxo dos últimos meses: quanto entrou, saiu e sobrou em cada mês, com a
 * média e o melhor e o pior mês. Meses antes do primeiro lançamento ficam fora.
 */
export function FlowHistoryCard({ className }: { className?: string }) {
  const [range, setRange] = useState<Range>("6");
  const query = useReports(today());
  return (
    <Widget
      title="Fluxo dos últimos meses"
      query={query}
      className={className}
      skeleton={<Skeleton className="h-[260px] rounded-[20px]" />}
      action={<WidgetLink href="/financas/relatorios">Relatórios</WidgetLink>}
    >
      {(data) => {
        const all = data.series;
        const first = all.findIndex((m) => Number(m.income) !== 0 || Number(m.expense) !== 0);
        const series = first === -1 ? [] : all.slice(Math.max(first, all.length - Number(range)));
        if (series.length === 0) {
          return <EmptyState icon={ReceiptText} title="Sem histórico ainda" description="Lance receitas e despesas para ver como o dinheiro entra e sai mês a mês." />;
        }
        const current = series.at(-1)!.month === monthStartOf(today());
        const closed = current ? series.slice(0, -1) : series;
        const base = closed.length > 0 ? closed : series;
        const totalCents = base.reduce((acc, m) => acc + centsOf(m.result), 0n);
        const average = decimalOf(totalCents / BigInt(base.length));
        const best = base.reduce((a, b) => (centsOf(b.result) > centsOf(a.result) ? b : a));
        const worst = base.reduce((a, b) => (centsOf(b.result) < centsOf(a.result) ? b : a));
        return (
          <div className="flex flex-1 flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <dl className="text-13 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                <div>
                  <dt className="text-text-muted">Sobra média por mês</dt>
                  <dd className="text-16 font-medium"><Money value={average} signed="auto" tone /></dd>
                </div>
                <div>
                  <dt className="text-text-muted">Total que sobrou</dt>
                  <dd className="text-16 font-medium"><Money value={decimalOf(totalCents)} signed="auto" tone /></dd>
                </div>
                <div>
                  <dt className="text-text-muted">Melhor mês</dt>
                  <dd className="font-medium">{monthShort(best.month)} · <Money value={best.result} signed="auto" /></dd>
                </div>
                <div>
                  <dt className="text-text-muted">Pior mês</dt>
                  <dd className="font-medium">{monthShort(worst.month)} · <Money value={worst.result} signed="auto" /></dd>
                </div>
              </dl>
              <SegmentedControl
                label="Período"
                options={[
                  { value: "6", label: "6 meses" },
                  { value: "12", label: "12 meses" },
                ]}
                value={range}
                onChange={setRange}
              />
            </div>
            <FlowHistoryChart series={series} title="Entradas, saídas e sobra por mês" height={240} />
            <div className="text-12 text-text-muted flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5"><Swatch color={0} /> Entrou</span>
              <span className="inline-flex items-center gap-1.5"><Swatch color={7} /> Saiu</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="bg-text inline-block h-0.5 w-3 rounded-full" /> Sobrou (entrou − saiu)</span>
              {current && closed.length > 0 && <span>Média, melhor e pior mês contam só meses fechados; {monthShort(series.at(-1)!.month)} ainda está em andamento.</span>}
            </div>
          </div>
        );
      }}
    </Widget>
  );
}

export function UpcomingCard({ className }: { className?: string }) {
  const query = useOverview();
  return (
    <Widget title="Próximos compromissos" query={query} className={className} skeleton={<Lines />} action={<WidgetLink href="/financas/agenda">Agenda</WidgetLink>}>
      {(data) =>
        data.upcoming.length === 0 ? (
          <EmptyState icon={CalendarClock} title="Nada previsto" description="Contas pendentes, faturas, recorrências e parcelas aparecem aqui." />
        ) : (
          <ul className="flex flex-col gap-1">
            {data.upcoming.map((event, index) => (
              <li key={`${event.refId}-${event.date}-${index}`} className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <p className="text-14 truncate">{event.label}</p>
                  <p className="text-12 text-text-muted flex items-center gap-2">
                    {event.overdue ? <span className="text-down">Venceu {shortDate(event.originalDate)}</span> : shortDate(event.date)}
                    {!event.confirmed && <Badge>estimado</Badge>}
                  </p>
                </div>
                <Money value={event.cents} signed="auto" className="text-14" />
              </li>
            ))}
          </ul>
        )
      }
    </Widget>
  );
}

export function CategoriesCard({ className, month }: { className?: string; month?: boolean }) {
  const query = useOverview();
  return (
    <Widget title={month === false ? "Gastos por categoria" : "Gastos do mês por categoria"} query={query} className={className} skeleton={<Lines />} action={<WidgetLink href="/financas/relatorios">Relatório</WidgetLink>}>
      {(data) => {
        const list = data.categories.filter((c) => Number(c.total) > 0).slice(0, 7);
        const top = list[0] ? Number(list[0].total) : 0;
        return list.length === 0 ? (
          <EmptyState icon={ReceiptText} title="Sem gastos no mês" description={`Nenhuma despesa atribuída a ${monthLabel(data.month)} ainda.`} />
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map((cat) => (
              <li key={cat.categoryId ?? "none"}>
                <div className="text-13 mb-1.5 flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <Swatch color={cat.color} />
                    <span className="truncate">{cat.categoryName}</span>
                  </span>
                  <Money value={cat.total} />
                </div>
                {/* Proporcional ao maior, não a 100%: o menor ainda aparece. */}
                <div aria-hidden className="bg-surface-sunken h-1.5 overflow-hidden rounded-full">
                  <div className="h-full rounded-full" style={{ width: `${top ? (Number(cat.total) / top) * 100 : 0}%`, background: `var(--color-series-${cat.color % 8})` }} />
                </div>
              </li>
            ))}
          </ul>
        );
      }}
    </Widget>
  );
}

export function BudgetsCard({ className }: { className?: string }) {
  const query = useOverview();
  return (
    <Widget title="Orçamentos" query={query} className={className} skeleton={<Lines />} action={<WidgetLink href="/financas/planejamento">Planejar</WidgetLink>}>
      {(data) =>
        data.budgets.length === 0 ? (
          <EmptyState icon={PiggyBank} title="Sem orçamentos" description="Defina limites por categoria em Planejamento para acompanhar o mês." />
        ) : (
          <ul className="flex flex-col gap-3">
            {data.budgets.slice(0, 6).map((b) => {
              const pct = b.usedPercent ?? 0;
              return (
                <li key={b.budgetId}>
                  <div className="text-13 mb-1.5 flex items-center justify-between gap-3">
                    <span className="truncate">{b.categoryName}</span>
                    <span className="text-text-muted tabular-nums" data-sensitive>
                      {Math.round(pct)}% de <Money value={b.planned} tone={false} />
                    </span>
                  </div>
                  <Bar percent={pct} tone={b.remaining.startsWith("-") ? "down" : b.atRisk ? "warn" : "up"} />
                  {b.atRisk && (
                    <p className={cn("text-12 mt-1", b.remaining.startsWith("-") ? "text-down" : "text-warn")}>
                      {b.remaining.startsWith("-") ? "Excedido" : "Em risco pelo ritmo atual"}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )
      }
    </Widget>
  );
}

export function TransactionRow({ row, onClick }: { row: Transaction; onClick?: () => void }) {
  const direction = directionOf(row.kind, row.negative);
  const where = row.cardName ? `${row.cardName}${row.installment ? ` · ${row.installment}/${row.installments}` : ""}` : row.toAccountName ? `${row.accountName} → ${row.toAccountName}` : row.accountName;
  return (
    <button type="button" onClick={onClick} className="hover:bg-surface-sunken -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[14px] px-2 py-2 text-left">
      <KindIcon kind={row.kind} negative={row.negative} />
      <div className="min-w-0 flex-1">
        <p className="text-14 truncate">{row.description}</p>
        <p className="text-12 text-text-muted truncate">
          {shortDate(row.date)} · {row.kind === "expense" || row.kind === "income" ? row.categoryName : row.kind === "transfer" ? "Transferência" : row.kind === "investment" ? "Aporte" : row.kind === "redemption" ? "Resgate" : row.kind === "invoice_payment" ? "Fatura" : row.kind === "debt_payment" ? "Dívida" : "Ajuste"}
          {where ? ` · ${where}` : ""}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Money value={row.amount} signed={direction === "neutral" ? undefined : direction} className="text-14" />
        {row.status === "pending" && <Badge tone="warn">pendente</Badge>}
      </div>
    </button>
  );
}

export function RecentCard({ className }: { className?: string }) {
  const query = useOverview();
  const [editing, setEditing] = useState<Transaction | null>(null);
  return (
    <Widget title="Últimas movimentações" query={query} className={className} skeleton={<Lines count={6} />} action={<WidgetLink href="/financas/lancamentos">Ver todas</WidgetLink>}>
      {(data) => (
        <>
          {data.recent.length === 0 ? (
            <EmptyState icon={ReceiptText} title="Nenhum lançamento" description="Use “Lançar” no topo ou importe um extrato OFX/CSV em Lançamentos." />
          ) : (
            <div className="flex flex-col">
              {data.recent.map((row) => (
                <TransactionRow key={row.id} row={row} onClick={() => setEditing(row)} />
              ))}
            </div>
          )}
          {editing && <TransactionModal initial={editing} onClose={() => setEditing(null)} />}
        </>
      )}
    </Widget>
  );
}

export function AlertsCard({ className }: { className?: string }) {
  const query = useOverview();
  return (
    <Widget title="Alertas" query={query} className={className} skeleton={<Lines count={3} />}>
      {(data) =>
        data.alerts.length === 0 ? (
          <EmptyState icon={Wallet} title="Tudo em ordem" description="Nenhum risco de saldo, orçamento ou vencimento nos próximos dias." />
        ) : (
          <ul className="flex flex-col gap-2">
            {data.alerts.slice(0, 6).map((alert) => (
              <li key={alert.id}>
                <Link href={alert.href} className="border-border hover:border-focus flex flex-col gap-1 rounded-[16px] border px-4 py-3">
                  <span className="flex items-center gap-2">
                    <Badge tone={alert.level === "danger" ? "down" : alert.level === "warning" ? "warn" : "muted"}>
                      {alert.level === "danger" ? "Urgente" : alert.level === "warning" ? "Atenção" : "Aviso"}
                    </Badge>
                    <span className="text-14 font-medium">{alert.title}</span>
                  </span>
                  <span className="text-13 text-text-muted" data-sensitive>
                    {alert.detail}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </Widget>
  );
}

/** Primeiro acesso: sem conta não há saldo, e sem saldo nenhum card diz nada. */
export function Onboarding() {
  const query = useOverview();
  if (!query.data?.empty) return null;
  return (
    <Card className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-18 font-medium">Comece cadastrando suas contas</h2>
        <p className="text-14 text-text-muted mt-1 max-w-[60ch]">
          Conta corrente, poupança, carteira digital ou dinheiro, com o saldo de hoje. Depois, cartões de crédito, contas fixas e
          o salário: a previsão e o “livre para investir” passam a funcionar.
        </p>
      </div>
      <Link href="/financas/contas" className={PRIMARY}>
        Cadastrar conta
      </Link>
    </Card>
  );
}

export { percentOf };
