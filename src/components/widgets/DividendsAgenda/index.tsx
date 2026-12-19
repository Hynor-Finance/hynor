"use client";

import { CalendarClock, Check, X } from "lucide-react";
import { useState } from "react";

import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget } from "@/components/ui/Widget";
import { CreditChip, ManualConfirm } from "@/components/investimentos/conferencia";
import { useDividends, useInvestConferencia } from "@/hooks/queries";
import { creditDate } from "@/lib/dividends";
import { cn } from "@/lib/cn";
import { centsToDecimal, formatCurrency, formatPerShare, formatQuantity, multiplyToCents } from "@/lib/format";
import type { DividendKind, DividendsReport } from "@/types/domain";

const FILTERS = [
  { value: "all", label: "Tudo" },
  { value: "announced", label: "A receber" },
  { value: "paid", label: "Data passou" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

/**
 * Rotulos por natureza do provento.
 *
 * Nao e cosmetico: dividendo e isento, JCP tem 15% retido na fonte, rendimento
 * de FII e isento para pessoa fisica e juros de titulo publico entram na
 * tabela regressiva. O rotulo e o que permite conferir o informe.
 */
const KIND_LABEL: Record<DividendKind, string> = {
  dividendo: "Dividendo",
  jcp: "JCP",
  rendimento: "Rendimento",
  juros: "Juros",
};

/** `"2026-03"` -> `"março de 2026"`. */
function monthLong(month: string) {
  const [year, index] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    new Date(year, index - 1, 1),
  );
}

/** `"2026-11-30"` -> `"30/11"`. */
function dayMonth(date: string) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** `"2026-12-14"` -> `"seg."` — o dia da semana sob o número. */
function weekday(date: string) {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "");
}

/** Quantos pagamentos aparecem antes de "Ver todos". */
const INITIAL = 10;

function AgendaSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-3.5 w-32 rounded-full" />
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <Skeleton className="size-11 shrink-0 rounded-avatar" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-3 w-44 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Agenda de proventos.
 *
 * Lista por mês de crédito, não tabela: sete colunas não cabem na metade de
 * uma tela sem rolagem lateral, e arrastar para ver o total é o oposto de uma
 * agenda. Cada linha lê da esquerda para a direita como uma frase — **dia**,
 * **o quê**, **quanto** — e o detalhe (data-com, quantidade, valor por cota)
 * fica numa segunda linha menor.
 *
 * **Duas datas por linha, e as duas importam.** A data-com decide quem recebe:
 * quem compra depois dela fica de fora. A de pagamento é quando o dinheiro cai,
 * e é ela que separa "a receber" de "recebido" e agrupa os meses.
 */
export function DividendsAgenda({
  className,
  selectedMonth = null,
  onClearMonth,
}: {
  className?: string;
  /**
   * Mês escolhido no gráfico, `AAAA-MM`.
   *
   * Filtra pela data de **crédito**, que é a mesma que forma a barra: clicar em
   * março tem de listar exatamente os pagamentos que somam aquela altura.
   */
  selectedMonth?: string | null;
  onClearMonth?: () => void;
}) {
  const query = useDividends();
  const credits = useInvestConferencia().data?.credits;
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState(false);

  return (
    <Widget<DividendsReport>
      title="Agenda de proventos"
      action={
        <SegmentedControl
          options={FILTERS}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setExpanded(false);
          }}
          label="Filtrar proventos"
        />
      }
      query={query}
      skeleton={<AgendaSkeleton />}
      className={className}
    >
      {(report) => {
        const rows = report.payments.filter(
          (payment) =>
            (filter === "all" || payment.status === filter) &&
            (!selectedMonth || creditDate(payment).slice(0, 7) === selectedMonth),
        );
        // Mês escolhido no gráfico: a lista inteira, é o que a barra soma.
        const visible = expanded || selectedMonth ? rows : rows.slice(0, INITIAL);

        const chip = selectedMonth && (
          <p className="mb-4 flex items-center gap-2">
            <span className="text-13 text-text-muted">Crédito em</span>
            <button
              type="button"
              onClick={onClearMonth}
              className="text-13 border-border bg-surface-sunken hover:border-focus flex h-8 items-center gap-1.5 rounded-full border px-3 font-medium press"
            >
              {monthLong(selectedMonth)}
              <X size={13} strokeWidth={2.5} aria-hidden />
              <span className="sr-only">— limpar o mês e ver todos</span>
            </button>
          </p>
        );

        if (rows.length === 0) {
          return (
            <>
              {chip}
              <EmptyState
                icon={CalendarClock}
                title={selectedMonth ? "Nenhum crédito neste mês" : "Nada neste filtro"}
                description={
                  selectedMonth
                    ? "Escolha outro mês no gráfico ou limpe o filtro para ver a agenda inteira."
                    : "Quando um provento for anunciado, ele aparece aqui com data-com e data de pagamento."
                }
              />
            </>
          );
        }

        // Grupos por mês de crédito, na ordem que a API manda (mais novo primeiro).
        const groups: { month: string; items: typeof rows }[] = [];
        for (const payment of visible) {
          const month = creditDate(payment).slice(0, 7);
          const last = groups.at(-1);
          if (last?.month === month) last.items.push(payment);
          else groups.push({ month, items: [payment] });
        }
        // Soma do mês sobre todas as linhas do filtro, não só as visíveis.
        const monthTotal = (month: string) =>
          centsToDecimal(
            rows
              .filter((payment) => creditDate(payment).slice(0, 7) === month)
              .reduce((sum, payment) => sum + multiplyToCents(payment.total, "1"), 0n),
          );

        return (
          <div className="flex flex-col gap-6">
            {chip}
            {groups.map((group) => (
              <section key={group.month} aria-labelledby={`agenda-${group.month}`}>
                <div className="border-border mb-1 flex items-baseline justify-between gap-3 border-b pb-2">
                  <h3 id={`agenda-${group.month}`} className="text-13 text-text-muted font-medium first-letter:uppercase">
                    {monthLong(group.month)}
                  </h3>
                  <span data-sensitive className="text-13 text-text-muted">
                    <span className="sr-only">Total do mês: </span>
                    {formatCurrency(monthTotal(group.month))}
                  </span>
                </div>

                <ul>
                  {group.items.map((payment) => {
                    const paid = payment.status === "paid";
                    return (
                      <li key={payment.id} className="border-border flex items-center gap-3 border-b py-3 last:border-b-0 sm:gap-4">
                        {/* Dia do crédito: o que se procura primeiro numa agenda. */}
                        <div
                          className={cn(
                            "rounded-avatar grid size-11 shrink-0 place-items-center content-center leading-none",
                            paid ? "bg-surface-sunken" : "border-border border border-dashed",
                          )}
                        >
                          {payment.payDate ? (
                            <>
                              <span className="text-16 font-semibold">{payment.payDate.slice(8, 10)}</span>
                              <span className="text-11 text-text-muted mt-0.5">{weekday(payment.payDate)}</span>
                            </>
                          ) : (
                            <span className="text-11 text-text-muted px-1 text-center">a definir</span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-14 font-medium">{payment.symbol}</span>
                            <span
                              className={cn(
                                "text-12 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium",
                                paid ? "text-up bg-up/10" : "text-text-muted bg-surface-sunken",
                              )}
                            >
                              {paid ? (
                                <Check size={12} strokeWidth={2.5} aria-hidden />
                              ) : (
                                <CalendarClock size={12} strokeWidth={2} aria-hidden />
                              )}
                              {KIND_LABEL[payment.kind]}
                              {/* A palavra carrega o estado; a cor e o ícone repetem. */}
                              <span className="sr-only">{paid ? ", recebido" : ", a receber"}</span>
                            </span>
                          </p>
                          <p className="mt-1">
                            <CreditChip status={credits?.[payment.id]} total={payment.total} />
                          </p>
                          <ManualConfirm eventId={payment.id} total={payment.total} payDate={payment.payDate} status={credits?.[payment.id]} />
                          <p data-sensitive className="text-12 text-text-muted mt-1">
                            Data-com {dayMonth(payment.exDate)} · {formatQuantity(payment.quantity, 0)} ×{" "}
                            {formatPerShare(payment.perShare)}
                            {!payment.payDate && <span className="sr-only">. Data de pagamento ainda não informada pela fonte</span>}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p data-sensitive className="text-14 font-medium">
                            {formatCurrency(payment.total)}
                          </p>
                          {/* JCP e dividendo americano: o que cai na conta já vem com IR retido. */}
                          {/[1-9]/.test(payment.withholding) && (
                            <p data-sensitive className="text-12 text-text-muted mt-1">
                              IR {formatCurrency(payment.withholding)}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            {!selectedMonth && rows.length > INITIAL && (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                className="text-13 border-border bg-surface-sunken hover:border-focus h-10 self-center rounded-full border px-5 font-medium press"
              >
                {expanded ? "Mostrar menos" : `Ver todos (${rows.length})`}
              </button>
            )}
          </div>
        );
      }}
    </Widget>
  );
}
