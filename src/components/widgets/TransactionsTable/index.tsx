"use client";

import { ArrowDownLeft, ArrowUpRight, Receipt, Split, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AssetLogo } from "@/components/ui/AssetLogo";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget } from "@/components/ui/Widget";
import { errorMessage } from "@/components/auth/form";
import { useDeleteWalletEntry, useHistory } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatRelativeDateTime } from "@/lib/format";
import type { EntryType, HistorySummary, Transaction } from "@/types/domain";

const FILTERS = [
  { value: "all", label: "Tudo" },
  { value: "buy", label: "Compras" },
  { value: "sell", label: "Vendas" },
  { value: "split", label: "Eventos" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

const HEAD = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";
const CELL = "text-14 py-3 pl-4 text-right whitespace-nowrap";

const BADGE = {
  buy: { label: "Compra", icon: ArrowDownLeft, tone: "text-up bg-up/10" },
  sell: { label: "Venda", icon: ArrowUpRight, tone: "text-down bg-down/10" },
  split: { label: "Desdobramento", icon: Split, tone: "text-text-muted bg-surface-sunken" },
} as const satisfies Record<EntryType, unknown>;

/**
 * Selo do tipo de lancamento.
 *
 * A palavra carrega o sentido; a cor e a seta so repetem. Mesma regra da
 * variacao percentual no resto do produto.
 */
function TypeBadge({ type, ratio }: { type: EntryType; ratio: Transaction["ratio"] }) {
  const badge = BADGE[type];
  const label = type === "split" && ratio && ratio.to < ratio.from ? "Grupamento" : badge.label;

  return (
    <span
      className={cn("text-13 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium", badge.tone)}
    >
      <badge.icon size={14} strokeWidth={2} aria-hidden />
      {label}
    </span>
  );
}

/** `"2025-03-10"` -> `"10/03/2025"`, sem passar por `Date`. */
function brDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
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

/**
 * Até 8 casas, sem zeros à direita: cripto mostra as frações, e uma ação que
 * sobrou fracionada de um grupamento também — arredondar esconderia o resto.
 */
function quantityOf(transaction: Transaction) {
  return formatQuantity(transaction.quantity);
}

/**
 * Extrato de lancamentos.
 *
 * A tabela do historico e a unica visao do que **de fato aconteceu** — a
 * carteira mostra o estado atual, e estado nao conta a historia. Vem do mais
 * recente para o mais antigo: quem abre esta tela quer ver o ultimo
 * lancamento, nao o primeiro.
 */
export function TransactionsTable({ className, symbol }: { className?: string; symbol?: string }) {
  const query = useHistory();
  const [filter, setFilter] = useState<Filter>("all");
  /** Linha pedindo confirmação de exclusão — uma por vez. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const removal = useDeleteWalletEntry();

  return (
    <Widget<HistorySummary>
      title={symbol ? `Lançamentos de ${symbol}` : "Lançamentos"}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {symbol && (
            <Link
              href="/investimentos/historico"
              scroll={false}
              aria-label={`Remover filtro ${symbol}`}
              className="text-13 border-border bg-surface-sunken hover:border-focus press flex h-9 items-center gap-1.5 rounded-full border ps-3.5 pe-2.5 font-medium"
            >
              {symbol}
              <X size={14} strokeWidth={2} aria-hidden className="text-text-muted" />
            </Link>
          )}
          <SegmentedControl
            options={FILTERS}
            value={filter}
            onChange={setFilter}
            label="Filtrar lançamentos"
          />
        </div>
      }
      query={query}
      skeleton={<TransactionsSkeleton />}
      className={className}
    >
      {(history) => {
        const scoped = symbol
          ? history.transactions.filter((transaction) => transaction.symbol === symbol)
          : history.transactions;
        const rows = scoped.filter((transaction) => filter === "all" || transaction.type === filter);

        if (rows.length === 0) {
          return scoped.length === 0 && symbol ? (
            <EmptyState
              icon={Receipt}
              title={`Nenhum lançamento de ${symbol}`}
              description="Remova o filtro acima para ver todos os lançamentos."
            />
          ) : history.transactions.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Nenhum lançamento ainda"
              description="Registre uma compra pela carteira ou importe o CSV da sua corretora."
            />
          ) : (
            <EmptyState
              icon={Receipt}
              title="Nenhum lançamento neste filtro"
              description="Troque o filtro acima ou registre um lançamento pela carteira."
            />
          );
        }

        return (
          <div className="relative -mx-1 overflow-x-auto px-1">
            {/*
              `relative`: os textos `sr-only` são `absolute`, e sem um ancestral
              posicionado escapam do recorte do scroll e alargam a página inteira.
            */}
            {removal.isError && (
              <p role="alert" className="text-13 text-down mb-3">
                {errorMessage(removal.error)}
              </p>
            )}
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">
                Lançamentos registrados, do mais recente ao mais antigo, com tipo, quantidade,
                preço, taxas, total da operação e a opção de excluir.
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
                  <th scope="col" className={cn(HEAD, "pr-0")}>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>

              <tbody>
                {rows.map((transaction) => (
                  <tr key={transaction.id} className="border-border border-b last:border-b-0">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      <span className="flex items-center gap-3">
                        <AssetLogo assetClass={transaction.assetClass} symbol={transaction.symbol} />
                        <span className="min-w-0">
                          <span className="text-14 block font-medium">{transaction.symbol}</span>
                          <span className="text-13 text-text-muted block truncate">
                            {transaction.name}
                          </span>
                        </span>
                      </span>
                    </th>

                    <td className={CELL}>
                      <TypeBadge type={transaction.type} ratio={transaction.ratio} />
                    </td>
                    <td className={cn(CELL, "text-text-muted")}>
                      {/* Meio-dia local: a data não tem hora, e meia-noite em
                          UTC cairia no dia anterior em fuso negativo. */}
                      {formatRelativeDateTime(`${transaction.date}T12:00:00`).split(",")[0]}
                    </td>
                    {transaction.type === "split" && transaction.ratio ? (
                      <>
                        <td className={CELL}>
                          {transaction.ratio.from} → {transaction.ratio.to}
                        </td>
                        {/* Evento não move dinheiro: traço, não "R$ 0,00". */}
                        <td className={cn(CELL, "text-text-muted")} aria-label="Não se aplica">
                          —
                        </td>
                        <td className={cn(CELL, "text-text-muted")} aria-label="Não se aplica">
                          —
                        </td>
                        <td className={cn(CELL, "text-text-muted")} aria-label="Não se aplica">
                          —
                        </td>
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
                    <td className={cn(CELL, "w-0 pr-0")}>
                      {confirming === transaction.id ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="text-13 text-text-muted mr-1">Excluir?</span>
                          <button
                            type="button"
                            autoFocus
                            disabled={removal.isPending}
                            onClick={() =>
                              removal.mutate(transaction.id, { onSettled: () => setConfirming(null) })
                            }
                            className="text-13 text-down bg-down/10 h-8 rounded-full px-3 font-medium press hover:opacity-90 disabled:opacity-40"
                          >
                            {removal.isPending ? "Excluindo…" : "Excluir"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirming(null)}
                            className="text-13 text-text-muted hover:text-text h-8 rounded-full px-3 font-medium transition-colors"
                          >
                            Manter
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            removal.reset();
                            setConfirming(transaction.id);
                          }}
                          aria-label={`Excluir lançamento de ${transaction.symbol} em ${brDate(transaction.date)}`}
                          className="text-text-muted hover:text-down grid size-8 place-items-center rounded-full transition-colors"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden />
                        </button>
                      )}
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
