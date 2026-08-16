"use client";

import { ArrowDownLeft, ArrowUpRight, Receipt } from "lucide-react";
import { useState } from "react";

import { AssetIcon } from "@/components/ui/AssetIcon";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget } from "@/components/ui/Widget";
import { useHistory } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatRelativeDateTime } from "@/lib/format";
import type { EntryType, HistorySummary, Transaction } from "@/types/domain";

const FILTERS = [
  { value: "all", label: "Tudo" },
  { value: "buy", label: "Compras" },
  { value: "sell", label: "Vendas" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

const HEAD = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";
const CELL = "text-14 py-3 pl-4 text-right whitespace-nowrap";

/**
 * Selo de compra ou venda.
 *
 * A palavra carrega a direcao; a cor e a seta so repetem. Mesma regra da
 * variacao percentual no resto do produto.
 */
function TypeBadge({ type }: { type: EntryType }) {
  const buy = type === "buy";
  const Icon = buy ? ArrowDownLeft : ArrowUpRight;

  return (
    <span
      className={cn(
        "text-13 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium",
        buy ? "text-up bg-up/10" : "text-down bg-down/10",
      )}
    >
      <Icon size={14} strokeWidth={2} aria-hidden />
      {buy ? "Compra" : "Venda"}
    </span>
  );
}

function TransactionsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2, 3, 4, 5, 6].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-3 w-32 rounded-full" />
          </div>
          {[0, 1, 2].map((cell) => (
            <Skeleton key={cell} className="h-3.5 w-20 shrink-0 rounded-full max-lg:hidden" />
          ))}
          <Skeleton className="h-3.5 w-24 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Cripto precisa de casas; ação e cota, não. */
function quantityOf(transaction: Transaction) {
  return formatQuantity(transaction.quantity, transaction.assetClass === "crypto" ? 8 : 0);
}

/**
 * Extrato de lancamentos.
 *
 * A tabela do historico e a unica visao do que **de fato aconteceu** — a
 * carteira mostra o estado atual, e estado nao conta a historia. Vem do mais
 * recente para o mais antigo: quem abre esta tela quer ver o ultimo
 * lancamento, nao o primeiro.
 */
export function TransactionsTable({ className }: { className?: string }) {
  const query = useHistory();
  const [filter, setFilter] = useState<Filter>("all");

  return (
    <Widget<HistorySummary>
      title="Lançamentos"
      action={
        <SegmentedControl
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          label="Filtrar lançamentos"
        />
      }
      query={query}
      skeleton={<TransactionsSkeleton />}
      className={className}
    >
      {(history) => {
        const rows = history.transactions.filter(
          (transaction) => filter === "all" || transaction.type === filter,
        );

        if (rows.length === 0) {
          return (
            <EmptyState
              icon={Receipt}
              title="Nenhum lançamento neste filtro"
              description="Troque o filtro acima ou registre um lançamento pela carteira."
            />
          );
        }

        return (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">
                Lançamentos registrados, do mais recente ao mais antigo, com tipo, quantidade,
                preço, taxas e total da operação.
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
                    Data
                  </th>
                  <th scope="col" className={HEAD}>
                    Quantidade
                  </th>
                  <th scope="col" className={HEAD}>
                    Preço
                  </th>
                  <th scope="col" className={HEAD}>
                    Taxas
                  </th>
                  <th scope="col" className={HEAD}>
                    Total
                  </th>
                </tr>
              </thead>

              <tbody>
                {rows.map((transaction) => (
                  <tr key={transaction.id} className="border-border border-b last:border-b-0">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      <span className="flex items-center gap-3">
                        <AssetIcon assetClass={transaction.assetClass} className="size-5" />
                        <span className="min-w-0">
                          <span className="text-14 block font-medium">{transaction.symbol}</span>
                          <span className="text-13 text-text-muted block truncate">
                            {transaction.name}
                          </span>
                        </span>
                      </span>
                    </th>

                    <td className={CELL}>
                      <TypeBadge type={transaction.type} />
                    </td>
                    <td className={cn(CELL, "text-text-muted")}>
                      {/* Meio-dia local: a data não tem hora, e meia-noite em
                          UTC cairia no dia anterior em fuso negativo. */}
                      {formatRelativeDateTime(`${transaction.date}T12:00:00`).split(",")[0]}
                    </td>
                    <td data-sensitive className={CELL}>
                      {quantityOf(transaction)}
                    </td>
                    <td data-sensitive className={CELL}>
                      {formatCurrency(transaction.price)}
                    </td>
                    <td className={cn(CELL, "text-text-muted")}>
                      {formatCurrency(transaction.fees)}
                    </td>
                    <td data-sensitive className={cn(CELL, "font-medium")}>
                      {formatCurrency(transaction.total)}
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
