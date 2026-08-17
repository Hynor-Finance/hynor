"use client";

import { CalendarClock, Check, X } from "lucide-react";
import { useState } from "react";

import { AssetIcon } from "@/components/ui/AssetIcon";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget } from "@/components/ui/Widget";
import { useDividends } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatRelativeDateTime } from "@/lib/format";
import type { DividendKind, DividendsReport } from "@/types/domain";

const FILTERS = [
  { value: "all", label: "Tudo" },
  { value: "announced", label: "A receber" },
  { value: "paid", label: "Recebidos" },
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

const HEAD = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";
const CELL = "text-14 py-3 pl-4 text-right whitespace-nowrap";

/** Data sem hora: meio-dia local não escorrega para o dia anterior. */
function shortDate(date: string) {
  return formatRelativeDateTime(`${date}T12:00:00`).split(",")[0];
}

/** `"2026-03"` -> `"março de 2026"`. */
function monthLong(month: string) {
  const [year, index] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    new Date(year, index - 1, 1),
  );
}

function AgendaSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-20 rounded-full" />
            <Skeleton className="h-3 w-28 rounded-full" />
          </div>
          {[0, 1, 2].map((cell) => (
            <Skeleton key={cell} className="h-3.5 w-16 shrink-0 rounded-full max-lg:hidden" />
          ))}
          <Skeleton className="h-3.5 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Agenda de proventos.
 *
 * **Duas datas por linha, e as duas importam.** A data-com decide quem recebe:
 * quem compra depois dela fica de fora, mesmo tendo o ativo no dia do
 * pagamento. A data de pagamento e quando o dinheiro cai — e o que separa
 * "anunciado" de "recebido" nesta tabela.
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
  const [filter, setFilter] = useState<Filter>("all");

  return (
    <Widget<DividendsReport>
      title="Agenda de proventos"
      action={
        <SegmentedControl
          options={FILTERS}
          value={filter}
          onChange={setFilter}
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
            (!selectedMonth || payment.payDate.slice(0, 7) === selectedMonth),
        );

        const chip = selectedMonth && (
          <p className="mb-4 flex items-center gap-2">
            <span className="text-13 text-text-muted">Crédito em</span>
            <button
              type="button"
              onClick={onClearMonth}
              className="text-13 border-border bg-surface-sunken hover:border-focus flex h-8 items-center gap-1.5 rounded-full border px-3 font-medium transition-colors"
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

        return (
          <div className="-mx-1 overflow-x-auto px-1">
            {chip}
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">
                Proventos anunciados e recebidos, com natureza, data-com, data de pagamento, valor
                por cota, quantidade e total.
              </caption>

              <thead>
                <tr className="border-border border-b">
                  <th scope="col" className="text-12 text-text-muted py-2 font-normal">
                    Ativo
                  </th>
                  <th scope="col" className={HEAD}>
                    Tipo
                  </th>
                  <th scope="col" className={HEAD}>
                    Data-com
                  </th>
                  <th scope="col" className={HEAD}>
                    Pagamento
                  </th>
                  <th scope="col" className={HEAD}>
                    Por cota
                  </th>
                  <th scope="col" className={HEAD}>
                    Quantidade
                  </th>
                  <th scope="col" className={HEAD}>
                    Total
                  </th>
                </tr>
              </thead>

              <tbody>
                {rows.map((payment) => (
                  <tr key={payment.id} className="border-border border-b last:border-b-0">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      <span className="flex items-center gap-3">
                        <AssetIcon assetClass={payment.assetClass} className="size-5" />
                        <span className="min-w-0">
                          <span className="text-14 block font-medium">{payment.symbol}</span>
                          <span className="text-13 text-text-muted block truncate">
                            {payment.name}
                          </span>
                        </span>
                      </span>
                    </th>

                    <td className={CELL}>
                      <span
                        className={cn(
                          "text-13 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium",
                          payment.status === "paid"
                            ? "text-up bg-up/10"
                            : "text-text-muted bg-surface-sunken",
                        )}
                      >
                        {payment.status === "paid" && (
                          <Check size={13} strokeWidth={2.5} aria-hidden />
                        )}
                        {KIND_LABEL[payment.kind]}
                        {/* A palavra carrega o estado; a cor e o ícone repetem. */}
                        <span className="sr-only">
                          {payment.status === "paid" ? ", recebido" : ", a receber"}
                        </span>
                      </span>
                    </td>

                    <td className={cn(CELL, "text-text-muted")}>{shortDate(payment.exDate)}</td>
                    <td className={CELL}>{shortDate(payment.payDate)}</td>
                    <td data-sensitive className={CELL}>
                      {formatCurrency(payment.perShare)}
                    </td>
                    <td data-sensitive className={cn(CELL, "text-text-muted")}>
                      {formatQuantity(payment.quantity, 0)}
                    </td>
                    <td data-sensitive className={cn(CELL, "font-medium")}>
                      {formatCurrency(payment.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }}
    </Widget>
  );
}
