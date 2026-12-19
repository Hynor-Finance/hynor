"use client";

import { Download, ReceiptText, Search, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";

import {
  Badge,
  DANGER,
  FIELD,
  KIND_LABEL,
  KindIcon,
  Money,
  SECONDARY,
  Swatch,
  brDate,
  directionOf,
  monthEndOf,
  monthLabel,
  monthStartOf,
  shiftMonth,
  today,
  centsOf,
  decimalOf,
} from "@/components/finance/kit";
import {
  CategoryOptions,
  TransactionModal,
} from "@/components/finance/TransactionModal";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import {
  useAccounts,
  useCards,
  useCategories,
  useExportTransactions,
  useFinanceMutation,
  useImports,
  useTransactions,
} from "@/hooks/finance-queries";
import { bulkTransactions, undoImport } from "@/lib/api/finance";
import { cn } from "@/lib/cn";
import type {
  Transaction,
  TransactionFilter,
  TransactionKind,
} from "@/types/finance";

function download(
  fileName: string,
  content: string,
  type = "text/csv;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * `month` de fora: a página já tem seu seletor de mês, a tabela segue ele e
 * mostra só o título. `title` troca o título nesse caso.
 */
export function TransactionsTable({
  initialFilter,
  month: controlled,
  title,
}: {
  initialFilter?: TransactionFilter;
  month?: string;
  title?: string;
}) {
  const now = today();
  const [ownMonth, setMonth] = useState(monthStartOf(now));
  const month = controlled ?? ownMonth;
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<TransactionFilter>(initialFilter ?? {});
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [bulkCategory, setBulkCategory] = useState("");

  const effective: TransactionFilter = {
    ...filter,
    q: search.trim() || undefined,
    ...((all && !controlled) || filter.invoiceMonth
      ? {}
      : { from: month, to: monthEndOf(month) }),
  };
  const query = useTransactions(effective);
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const exporter = useExportTransactions();
  const bulk = useFinanceMutation(bulkTransactions);

  const rows = useMemo(() => query.data ?? [], [query.data]);
  const totals = useMemo(() => {
    let inflow = 0n;
    let outflow = 0n;
    for (const row of rows) {
      const cents = centsOf(row.amount);
      const direction = directionOf(row.kind, row.negative);
      if (row.kind === "invoice_payment") continue; // the purchases already counted
      if (direction === "in") inflow += cents;
      else if (direction === "out") outflow += cents;
    }
    return {
      inflow: decimalOf(inflow),
      outflow: decimalOf(outflow),
      net: decimalOf(inflow - outflow),
    };
  }, [rows]);

  const set = (key: keyof TransactionFilter, value: string) =>
    setFilter((f) => ({ ...f, [key]: value || undefined }));
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {controlled ? (
          <h2 className="text-16 font-medium">
            {title ?? "Lançamentos do mês"}
          </h2>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={SECONDARY}
              onClick={() => setMonth(shiftMonth(month, -1))}
              disabled={all}
              aria-label="Mês anterior"
            >
              ‹
            </button>
            <h2 className="text-16 min-w-[160px] text-center font-medium first-letter:uppercase">
              {all ? "Todo o período" : monthLabel(month)}
            </h2>
            <button
              type="button"
              className={SECONDARY}
              onClick={() => setMonth(shiftMonth(month, 1))}
              disabled={all}
              aria-label="Próximo mês"
            >
              ›
            </button>
            <button
              type="button"
              className={cn(SECONDARY, all && "border-focus")}
              onClick={() => setAll(!all)}
            >
              {all ? "Por mês" : "Tudo"}
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={SECONDARY}
            disabled={exporter.isPending}
            onClick={() =>
              exporter.mutate(effective, {
                onSuccess: (file) => download(file.fileName, file.content),
              })
            }
          >
            <Download size={14} aria-hidden />
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search
            size={16}
            aria-hidden
            className="text-text-muted pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
          />
          <input
            aria-label="Pesquisar lançamentos"
            placeholder="Pesquisar descrição, favorecido, etiqueta"
            className={cn(FIELD, "pl-10")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Conta"
          className={FIELD}
          value={filter.accountId ?? ""}
          onChange={(e) => set("accountId", e.target.value)}
        >
          <option value="">Todas as contas</option>
          {(accounts.data ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Cartão"
          className={FIELD}
          value={filter.cardId ?? ""}
          onChange={(e) => set("cardId", e.target.value)}
        >
          <option value="">Todos os cartões</option>
          {(cards.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Tipo"
          className={FIELD}
          value={filter.kind ?? ""}
          onChange={(e) => set("kind", e.target.value)}
        >
          <option value="">Todos os tipos</option>
          {(Object.keys(KIND_LABEL) as TransactionKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <select
          aria-label="Situação"
          className={FIELD}
          value={filter.status ?? ""}
          onChange={(e) => set("status", e.target.value)}
        >
          <option value="">Efetivados e pendentes</option>
          <option value="paid">Efetivados</option>
          <option value="pending">Pendentes</option>
        </select>
        <select
          aria-label="Categoria"
          className={cn(FIELD, "lg:col-span-2")}
          value={filter.categoryId ?? ""}
          onChange={(e) => set("categoryId", e.target.value)}
        >
          <option value="">Todas as categorias</option>
          {(categories.data ?? [])
            .filter((c) => !c.parentId)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Origem"
          className={FIELD}
          value={filter.source ?? ""}
          onChange={(e) => set("source", e.target.value)}
        >
          <option value="">Qualquer origem</option>
          <option value="manual">Manual</option>
          <option value="ofx">OFX</option>
          <option value="csv">CSV</option>
          <option value="recurrence">Recorrência</option>
        </select>
      </div>

      <div className="text-13 flex flex-wrap gap-x-6 gap-y-1">
        <span className="text-text-muted">
          Entradas <Money value={totals.inflow} signed="in" />
        </span>
        <span className="text-text-muted">
          Saídas <Money value={totals.outflow} signed="out" />
        </span>
        <span className="text-text-muted">
          Saldo <Money value={totals.net} signed="auto" />
        </span>
        <span className="text-text-muted">
          {rows.length} lançamento{rows.length === 1 ? "" : "s"}
        </span>
      </div>

      {selected.size > 0 && (
        <div className="bg-surface-sunken flex flex-wrap items-center gap-3 rounded-[18px] px-4 py-3">
          <span className="text-13 font-medium">
            {selected.size} selecionado(s)
          </span>
          <select
            aria-label="Nova categoria"
            className={cn(FIELD, "h-9 w-auto")}
            value={bulkCategory}
            onChange={(e) => setBulkCategory(e.target.value)}
          >
            <option value="">Trocar categoria…</option>
            <CategoryOptions
              categories={categories.data ?? []}
              kind="expense"
            />
            <CategoryOptions categories={categories.data ?? []} kind="income" />
          </select>
          <button
            type="button"
            className={SECONDARY}
            disabled={!bulkCategory || bulk.isPending}
            onClick={() =>
              bulk.mutate(
                { ids: [...selected], categoryId: bulkCategory },
                { onSuccess: () => setSelected(new Set()) },
              )
            }
          >
            Aplicar
          </button>
          <button
            type="button"
            className={SECONDARY}
            disabled={bulk.isPending}
            onClick={() =>
              bulk.mutate(
                { ids: [...selected], status: "paid" },
                { onSuccess: () => setSelected(new Set()) },
              )
            }
          >
            Marcar como efetivado
          </button>
          <button
            type="button"
            className={DANGER}
            disabled={bulk.isPending}
            onClick={() =>
              bulk.mutate(
                { ids: [...selected], remove: true },
                { onSuccess: () => setSelected(new Set()) },
              )
            }
          >
            Excluir
          </button>
          <button
            type="button"
            className="text-13 text-text-muted hover:text-text ms-auto"
            onClick={() => setSelected(new Set())}
          >
            Limpar seleção
          </button>
        </div>
      )}

      {query.isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-[14px]" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="Nenhum lançamento aqui"
          description="Mude o período ou os filtros, lance à mão ou importe um extrato."
        />
      ) : (
        /* A tabela rola, não comprime: apertar quebraria valores no meio. */
        <div className="-mx-2 overflow-x-auto">
          <table className="text-13 w-full min-w-[880px] border-separate border-spacing-0">
            <thead>
              <tr className="text-text-muted text-left">
                <th className="w-8 px-2 py-2 font-normal">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos"
                    className="accent-[var(--color-up)]"
                    checked={selected.size === rows.length}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? new Set(rows.map((r) => r.id))
                          : new Set(),
                      )
                    }
                  />
                </th>
                <th className="px-2 py-2 font-normal">Data</th>
                <th className="px-2 py-2 font-normal">Descrição</th>
                <th className="px-2 py-2 font-normal">Categoria</th>
                <th className="px-2 py-2 font-normal">Conta / cartão</th>
                <th className="px-2 py-2 font-normal">Situação</th>
                <th className="px-2 py-2 text-right font-normal">Valor</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const direction = directionOf(row.kind, row.negative);
                return (
                  <tr
                    key={row.id}
                    className="hover:bg-surface-sunken cursor-pointer"
                    onClick={() => setEditing(row)}
                  >
                    <td
                      className="border-border border-t px-2 py-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Selecionar ${row.description}`}
                        className="accent-[var(--color-up)]"
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                      />
                    </td>
                    <td className="border-border border-t px-2 py-2 whitespace-nowrap tabular-nums">
                      {brDate(row.date)}
                    </td>
                    <td className="border-border border-t px-2 py-2">
                      <div className="flex items-center gap-3">
                        <KindIcon kind={row.kind} negative={row.negative} />
                        <div className="min-w-0">
                          <p className="text-14 max-w-[320px] truncate">
                            {row.description}
                          </p>
                          <p className="text-12 text-text-muted">
                            {KIND_LABEL[row.kind]}
                            {row.negative && row.kind === "expense"
                              ? " · estorno"
                              : ""}
                            {row.installment
                              ? ` · parcela ${row.installment}/${row.installments}`
                              : ""}
                            {row.source !== "manual"
                              ? ` · ${row.source.toUpperCase()}`
                              : ""}
                            {row.tags.length ? ` · ${row.tags.join(", ")}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="border-border border-t px-2 py-2">
                      {row.kind === "expense" || row.kind === "income" ? (
                        <span className="flex items-center gap-2">
                          <Swatch color={row.color} />
                          <span className="max-w-[200px] truncate">
                            {row.categoryName}
                          </span>
                        </span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                    <td className="border-border text-text-muted border-t px-2 py-2">
                      {row.cardName
                        ? `${row.cardName} · fatura ${row.invoiceMonth ? `${row.invoiceMonth.slice(5, 7)}/${row.invoiceMonth.slice(0, 4)}` : ""}`
                        : row.toAccountName
                          ? `${row.accountName} → ${row.toAccountName}`
                          : (row.accountName ?? "—")}
                    </td>
                    <td className="border-border border-t px-2 py-2">
                      {row.status === "pending" ? (
                        <Badge
                          tone={
                            (row.dueDate ?? row.date) < now ? "down" : "warn"
                          }
                        >
                          {(row.dueDate ?? row.date) < now
                            ? "vencido"
                            : `vence ${brDate(row.dueDate ?? row.date).slice(0, 5)}`}
                        </Badge>
                      ) : (
                        <Badge>efetivado</Badge>
                      )}
                    </td>
                    <td className="border-border border-t px-2 py-2 text-right">
                      <Money
                        value={row.amount}
                        signed={direction === "neutral" ? undefined : direction}
                        className="text-14 font-medium"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <TransactionModal initial={editing} onClose={() => setEditing(null)} />
      )}
    </Card>
  );
}

export function ImportsCard() {
  const query = useImports();
  const undo = useFinanceMutation(undoImport);
  const [confirm, setConfirm] = useState<string | null>(null);
  if (!query.data?.length) return null;
  return (
    <Card>
      <h2 className="text-16 mb-3 font-medium">Importações</h2>
      <ul className="flex flex-col gap-2">
        {query.data.slice(0, 8).map((batch) => (
          <li
            key={batch.id}
            className="text-13 flex items-center justify-between gap-3"
          >
            <span className="min-w-0 truncate">
              {batch.fileName}{" "}
              <span className="text-text-muted">
                · {batch.format.toUpperCase()} · {batch.rows} linhas ·{" "}
                {brDate(batch.createdAt.slice(0, 10))}
              </span>
            </span>
            {confirm === batch.id ? (
              <span className="flex gap-2">
                <button
                  type="button"
                  className={DANGER}
                  onClick={() =>
                    undo.mutate(batch.id, { onSuccess: () => setConfirm(null) })
                  }
                >
                  Desfazer mesmo
                </button>
                <button
                  type="button"
                  className={SECONDARY}
                  onClick={() => setConfirm(null)}
                >
                  Cancelar
                </button>
              </span>
            ) : (
              <button
                type="button"
                className={SECONDARY}
                onClick={() => setConfirm(batch.id)}
              >
                <Undo2 size={14} aria-hidden />
                Desfazer
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
