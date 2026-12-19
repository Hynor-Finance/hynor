"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check as CheckIcon,
  ChevronDown,
  CircleCheck,
  Pencil,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { RealizeModal, RecurrenceModal } from "@/components/finance/agenda";
import { ImportAction } from "@/components/finance/ImportModal";
import {
  Badge,
  Check,
  DANGER,
  FIELD,
  FormError,
  GHOST,
  Modal,
  Money,
  MoneyInput,
  PRIMARY,
  SECONDARY,
  Swatch,
  centsOf,
  decimalOf,
  fromField,
  toField,
  monthEndOf,
  monthLabel,
  monthStartOf,
  shiftMonth,
  today,
} from "@/components/finance/kit";
import { TransactionModal } from "@/components/finance/TransactionModal";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  useAccounts,
  useAgenda,
  useCards,
  useCategories,
  useFinanceMutation,
  useRecurrences,
  useSuggestions,
  useTransactions,
} from "@/hooks/finance-queries";
import {
  bulkTransactions,
  cancelRecurrence,
  deleteTransaction,
  realizeRecurrence,
  updateTransaction,
} from "@/lib/api/finance";
import { cn } from "@/lib/cn";
import { formatCurrency as formatMoney } from "@/lib/format";
import type {
  AgendaItem,
  Category,
  NewTransaction,
  Recurrence,
  RecurrenceSuggestion,
  Transaction,
} from "@/types/finance";

type Kind = "income" | "expense";

const COPY = {
  expense: {
    add: "Lançar despesa",
    addHint: "Gastou alguma coisa? Lance aqui.",
    addBill: "Conta a pagar",
    spent: "Já gastou em",
    open: "Falta pagar",
    total: "Total do mês",
    toSettle: "Contas a pagar",
    toSettleEmpty: "Nenhuma conta pendente neste mês.",
    toSettleHint:
      "Aluguel, luz, internet: cadastre como conta fixa e elas aparecem aqui todo mês, prontas para marcar como pagas.",
    overdue: "Atrasadas",
    thisMonth: "Este mês",
    confirm: "Paguei",
    settledList: "Já pagas",
    fixed: "Contas fixas",
    newFixed: "Nova conta fixa",
    fixedHint: "Nada cadastrado. Contas que se repetem todo mês ficam aqui.",
    byCategory: "Para onde foi o dinheiro",
    list: "Tudo que você gastou",
    empty: "Nenhuma despesa lançada neste mês.",
  },
  income: {
    add: "Lançar receita",
    addHint: "Recebeu dinheiro? Lance aqui.",
    addBill: "Valor a receber",
    spent: "Já recebeu em",
    open: "Falta receber",
    total: "Total do mês",
    toSettle: "A receber",
    toSettleEmpty: "Nada pendente para receber neste mês.",
    toSettleHint:
      "Salário, pró-labore, aluguel recebido: cadastre como receita fixa e ela aparece aqui todo mês.",
    overdue: "Atrasadas",
    thisMonth: "Este mês",
    confirm: "Recebi",
    settledList: "Já recebidas",
    fixed: "Receitas fixas",
    newFixed: "Nova receita fixa",
    fixedHint: "Nada cadastrado. Receitas que se repetem todo mês ficam aqui.",
    byCategory: "De onde veio o dinheiro",
    list: "Tudo que você recebeu",
    empty: "Nenhuma receita lançada neste mês.",
  },
} as const;

const PRIMARY_SM =
  "text-13 bg-text text-bg flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 font-medium press hover:opacity-90 disabled:opacity-40";
const ICON_BUTTON =
  "text-text-muted hover:text-text hover:bg-surface-sunken press grid size-9 shrink-0 place-items-center rounded-full";

/** Valor no total do tipo: estorno de despesa reduz, nunca soma. */
function signedCents(t: Transaction): bigint {
  const value = centsOf(t.amount);
  return t.negative ? -value : value;
}

function sumCents(values: string[]): bigint {
  return values.reduce((acc, v) => acc + centsOf(v), 0n);
}

function rootOf(
  categoryId: string | null,
  categories: Category[],
): Category | null {
  const category = categories.find((c) => c.id === categoryId);
  if (!category) return null;
  return category.parentId
    ? (categories.find((c) => c.id === category.parentId) ?? category)
    : category;
}

function daysUntil(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

/** "vence em 3 dias", "venceu há 2 dias": a data em linguagem de gente. */
function dueText(date: string, kind: Kind): string {
  const diff = daysUntil(today(), date);
  const verb = kind === "expense" ? "vence" : "previsto";
  const s = (n: number) => (n === 1 ? "dia" : "dias");
  if (diff < 0)
    return kind === "expense"
      ? `venceu há ${-diff} ${s(-diff)}`
      : `atrasado há ${-diff} ${s(-diff)}`;
  if (diff === 0) return `${verb} hoje`;
  if (diff === 1) return `${verb} amanhã`;
  return `${verb} em ${diff} ${s(diff)}`;
}

const MONTH_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/** Bloco de data de calendário: dia grande, mês pequeno embaixo. */
function DateBlock({ date, tone }: { date: string; tone?: "down" }) {
  return (
    <span
      className={cn(
        "border-border bg-surface-sunken flex size-12 shrink-0 flex-col items-center justify-center rounded-[14px] border leading-none",
        tone === "down" && "border-down/40 text-down",
      )}
    >
      <span className="text-18 font-semibold tabular-nums">
        {Number(date.slice(8, 10))}
      </span>
      <span className="text-11 mt-0.5 uppercase">
        {MONTH_SHORT[Number(date.slice(5, 7)) - 1]}
      </span>
    </span>
  );
}

/** Variação com seta e sinal juntos (regra 5). Em despesa, subir é ruim. */
function Change({
  now,
  before,
  kind,
}: {
  now: bigint;
  before: bigint;
  kind: Kind;
}) {
  // Mês sem nada pago ainda: "−100%" só assusta, não informa.
  if (before <= 0n || now <= 0n) return null;
  const pct = Number(((now - before) * 1000n) / before) / 10;
  if (pct === 0)
    return (
      <span className="text-12 text-text-muted">igual ao mês anterior</span>
    );
  const up = pct > 0;
  const good = kind === "income" ? up : !up;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "text-12 inline-flex items-center gap-0.5 tabular-nums",
        good ? "text-up" : "text-down",
      )}
      data-sensitive
    >
      <Icon size={12} aria-hidden />
      {up ? "+" : "−"}
      {Math.abs(pct).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs
      mês anterior inteiro
    </span>
  );
}

// ------------------------------------------------------------------ resumo

function Summary({
  kind,
  month,
  setMonth,
  paid,
  open,
  before,
  loading,
  onAdd,
  onAddBill,
}: {
  kind: Kind;
  month: string;
  setMonth: (month: string) => void;
  paid: bigint;
  open: bigint;
  before: bigint;
  loading: boolean;
  onAdd: () => void;
  onAddBill: () => void;
}) {
  const copy = COPY[kind];
  const total = paid + open;
  const pct = total > 0n ? Number((paid * 1000n) / total) / 10 : 0;
  const monthName = monthLabel(month).split(" ")[0];

  return (
    <Card className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={SECONDARY}
            onClick={() => setMonth(shiftMonth(month, -1))}
            aria-label="Mês anterior"
          >
            ‹
          </button>
          <h2 className="text-16 min-w-[170px] text-center font-medium first-letter:uppercase">
            {monthLabel(month)}
          </h2>
          <button
            type="button"
            className={SECONDARY}
            onClick={() => setMonth(shiftMonth(month, 1))}
            aria-label="Próximo mês"
          >
            ›
          </button>
          {month !== monthStartOf(today()) && (
            <button
              type="button"
              className={GHOST}
              onClick={() => setMonth(monthStartOf(today()))}
            >
              Voltar para hoje
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={SECONDARY} onClick={onAddBill}>
            <Plus size={14} aria-hidden />
            {copy.addBill}
          </button>
          <button type="button" className={PRIMARY} onClick={onAdd}>
            <Plus size={16} strokeWidth={2.25} aria-hidden />
            {copy.add}
          </button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-24 rounded-[20px]" />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <p className="text-13 text-text-muted">
                {copy.spent} {monthName}
              </p>
              <p className="text-34 font-semibold">
                <Money value={decimalOf(paid)} />
              </p>
              <Change now={paid} before={before} kind={kind} />
            </div>
            <div>
              <p className="text-13 text-text-muted">{copy.open}</p>
              <p
                className={cn(
                  "text-24 font-semibold",
                  open > 0n && kind === "expense" && "text-warn",
                )}
              >
                <Money value={decimalOf(open)} />
              </p>
            </div>
            <div>
              <p className="text-13 text-text-muted">{copy.total}</p>
              <p className="text-24 font-semibold">
                <Money value={decimalOf(total)} />
              </p>
            </div>
          </div>
          {total > 0n && (
            <div className="flex flex-col gap-1.5">
              <div
                className="bg-surface-sunken flex h-2.5 overflow-hidden rounded-full"
                aria-hidden
              >
                <div
                  className="bg-up h-full transition-[width] duration-500 motion-reduce:transition-none"
                  style={{ width: `${pct}%` }}
                />
                <div className="bg-warn/70 h-full flex-1" />
              </div>
              <p className="text-12 text-text-muted tabular-nums" data-sensitive>
                {pct.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% do
                mês já {kind === "expense" ? "pago" : "recebido"}
              </p>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------- contas a pagar

/**
 * Valor deste mês de uma conta que varia (cartão alimentação, energia).
 * Numa ocorrência da conta fixa, grava o mês como pendente com o valor novo:
 * a conta fixa segue com o valor médio para os próximos meses.
 */
function AdjustModal({
  item,
  kind,
  fixedAmount,
  onClose,
}: {
  item: AgendaItem;
  kind: Kind;
  fixedAmount?: string;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(toField(item.amount));
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation(async (value: string): Promise<void> => {
    await (item.kind === "recurrence"
      ? realizeRecurrence(item.refId, {
          occurrence: item.occurrence!,
          amount: value,
          date: item.occurrence!,
          status: "pending",
        })
      : updateTransaction(item.refId, { amount: value }));
  });
  const month = monthLabel(monthStartOf(item.date)).split(" ")[0];

  return (
    <Modal title={`Valor de ${month}: ${item.label}`} onClose={onClose} width={440}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || !/[1-9]/.test(value))
            return setError("Informe um valor maior que zero.");
          save.mutate(value, { onSuccess: onClose });
        }}
      >
        <MoneyInput
          label={kind === "expense" ? "Quanto veio este mês" : "Quanto vai entrar este mês"}
          value={amount}
          onChange={setAmount}
          autoFocus
          required
        />
        <p className="text-13 text-text-muted">
          Muda só {month}.
          {fixedAmount && (
            <>
              {" "}
              Os próximos meses continuam com{" "}
              <Money value={fixedAmount} className="text-text font-medium" />.
              Para mudar de vez, edite em{" "}
              {kind === "expense" ? "Contas fixas" : "Receitas fixas"}.
            </>
          )}
        </p>
        <FormError error={error ?? save.error} />
        <div className="flex justify-end gap-2">
          <button type="button" className={GHOST} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={PRIMARY} disabled={save.isPending}>
            {save.isPending ? "Salvando…" : "Salvar valor"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SettleRow({
  item,
  kind,
  onRealize,
  onMarkPaid,
  onAdjust,
  adjusted,
  busy,
}: {
  item: AgendaItem;
  kind: Kind;
  onRealize: (item: AgendaItem) => void;
  onMarkPaid: (item: AgendaItem) => void;
  onAdjust: (item: AgendaItem) => void;
  /** Ocorrência de conta fixa já com o valor do mês ajustado. */
  adjusted: boolean;
  busy: boolean;
}) {
  const copy = COPY[kind];
  const overdue = item.status === "overdue";
  const editable = item.kind === "recurrence" || item.kind === "transaction";
  const origin = adjusted
    ? kind === "expense"
      ? "conta fixa · valor do mês ajustado"
      : "receita fixa · valor do mês ajustado"
    : item.kind === "recurrence"
      ? kind === "expense"
        ? "conta fixa"
        : "receita fixa"
      : item.kind === "invoice"
        ? "fatura do cartão"
        : item.kind === "debt"
          ? "parcela de dívida"
          : null;

  return (
    <li className="border-border flex items-center gap-3 border-t py-3 first:border-t-0">
      <DateBlock date={item.date} tone={overdue ? "down" : undefined} />
      <div className="min-w-0 flex-1">
        <p className="text-14 truncate font-medium">{item.label}</p>
        <p className="text-12 text-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={cn(overdue && "text-down font-medium")}>
            {item.status === "auto" ? "débito automático" : dueText(item.date, kind)}
          </span>
          {origin && <span>· {origin}</span>}
          {item.estimated && <span>· valor estimado</span>}
        </p>
      </div>
      {editable ? (
        <button
          type="button"
          className="hover:bg-surface-sunken press group flex shrink-0 items-center gap-1.5 rounded-full py-1.5 pr-2 pl-3"
          onClick={() => onAdjust(item)}
          title="Alterar o valor deste mês"
          aria-label={`Alterar o valor de ${item.label} neste mês`}
        >
          <Money value={item.amount} className="text-16 font-semibold" />
          <Pencil
            size={14}
            aria-hidden
            className="text-text-muted group-hover:text-text"
          />
        </button>
      ) : (
        <Money value={item.amount} className="text-16 font-semibold" />
      )}
      <div className="flex w-32 shrink-0 justify-end">
        {editable ? (
          <button
            type="button"
            className={PRIMARY_SM}
            disabled={busy}
            onClick={() =>
              item.kind === "recurrence" ? onRealize(item) : onMarkPaid(item)
            }
          >
            <CheckIcon size={14} strokeWidth={2.5} aria-hidden />
            {copy.confirm}
          </button>
        ) : (
          <Link
            href={item.kind === "invoice" ? "/financas/contas" : "/financas/planejamento"}
            className={SECONDARY}
          >
            {item.kind === "invoice" ? "Pagar fatura" : "Ver dívida"}
            <ArrowRight size={14} aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}

function ToSettle({
  kind,
  open,
  settled,
  loading,
  onAddBill,
}: {
  kind: Kind;
  open: AgendaItem[];
  settled: AgendaItem[];
  loading: boolean;
  onAddBill: () => void;
}) {
  const copy = COPY[kind];
  const [realizing, setRealizing] = useState<AgendaItem | null>(null);
  const [adjusting, setAdjusting] = useState<AgendaItem | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const recurrences = useRecurrences();
  const pending = useTransactions({ kind, status: "pending" });
  const recurrenceOf = (item: AgendaItem): Recurrence | undefined => {
    const id =
      item.kind === "recurrence"
        ? item.refId
        : (pending.data ?? []).find((t) => t.id === item.refId)?.recurrenceId;
    return id ? (recurrences.data ?? []).find((r) => r.id === id) : undefined;
  };
  const markPaid = useFinanceMutation((id: string) =>
    bulkTransactions({ ids: [id], status: "paid" }),
  );

  const overdue = open.filter((i) => i.status === "overdue");
  const upcoming = open.filter((i) => i.status !== "overdue");
  const openTotal = decimalOf(sumCents(open.map((i) => i.amount)));
  const settledTotal = decimalOf(sumCents(settled.map((i) => i.amount)));

  const row = (item: AgendaItem) => (
    <SettleRow
      key={item.id}
      item={item}
      kind={kind}
      onRealize={setRealizing}
      onMarkPaid={(i) => markPaid.mutate(i.refId)}
      onAdjust={setAdjusting}
      adjusted={item.kind === "transaction" && Boolean(recurrenceOf(item))}
      busy={markPaid.isPending}
    />
  );

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-18 font-medium">{copy.toSettle}</h2>
          {open.length > 0 && (
            <p className="text-13 text-text-muted mt-0.5">
              {open.length} {open.length === 1 ? "pendente" : "pendentes"} ·{" "}
              <Money value={openTotal} className="text-text font-medium" />
            </p>
          )}
        </div>
        <button type="button" className={SECONDARY} onClick={onAddBill}>
          <Plus size={14} aria-hidden />
          {copy.addBill}
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-14 rounded-[14px]" />
          ))}
        </div>
      ) : open.length === 0 ? (
        <div className="bg-surface-sunken flex items-start gap-3 rounded-[18px] p-4">
          <CircleCheck size={20} className="text-up mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="text-14 font-medium">{copy.toSettleEmpty}</p>
            <p className="text-13 text-text-muted mt-0.5">{copy.toSettleHint}</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {overdue.length > 0 && (
            <div>
              <p className="text-12 text-down mb-1 font-medium tracking-wide uppercase">
                {copy.overdue}
              </p>
              <ul className="flex flex-col">{overdue.map(row)}</ul>
            </div>
          )}
          {upcoming.length > 0 && (
            <div>
              {overdue.length > 0 && (
                <p className="text-12 text-text-muted mb-1 font-medium tracking-wide uppercase">
                  {copy.thisMonth}
                </p>
              )}
              <ul className="flex flex-col">{upcoming.map(row)}</ul>
            </div>
          )}
        </div>
      )}

      {settled.length > 0 && (
        <div className="border-border border-t pt-3">
          <button
            type="button"
            className="text-13 text-text-muted hover:text-text press flex w-full items-center justify-between gap-3"
            onClick={() => setShowSettled(!showSettled)}
            aria-expanded={showSettled}
          >
            <span className="flex items-center gap-2">
              <CircleCheck size={16} className="text-up" aria-hidden />
              {copy.settledList} ({settled.length})
            </span>
            <span className="flex items-center gap-2">
              <Money value={settledTotal} />
              <ChevronDown
                size={16}
                aria-hidden
                className={cn(
                  "transition-transform motion-reduce:transition-none",
                  showSettled && "rotate-180",
                )}
              />
            </span>
          </button>
          {showSettled && (
            <ul className="mt-2 flex flex-col">
              {settled.map((item) => (
                <li
                  key={item.id}
                  className="text-13 flex items-center gap-3 py-1.5"
                >
                  <CheckIcon size={14} className="text-up shrink-0" aria-hidden />
                  <span className="text-text-muted w-12 shrink-0 tabular-nums">
                    {item.date.slice(8, 10)}/{item.date.slice(5, 7)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <Money value={item.amount} className="text-text-muted" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {realizing && (
        <RealizeModal item={realizing} onClose={() => setRealizing(null)} />
      )}
      {adjusting && (
        <AdjustModal
          item={adjusting}
          kind={kind}
          fixedAmount={recurrenceOf(adjusting)?.amount}
          onClose={() => setAdjusting(null)}
        />
      )}
    </Card>
  );
}

// ----------------------------------------------------------- contas fixas

function FixedList({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  const recurrences = useRecurrences();
  const suggestions = useSuggestions();
  const [modal, setModal] = useState<{
    initial?: Recurrence;
    suggestion?: RecurrenceSuggestion;
  } | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [withHistory, setWithHistory] = useState(false);
  // Lançamentos que vieram das contas fixas: para apagar o histórico junto.
  const history = useTransactions({ kind, source: "recurrence" });
  const remove = useFinanceMutation(
    async ({ id, ids }: { id: string; ids: string[] }) => {
      await cancelRecurrence(id);
      if (ids.length > 0) await bulkTransactions({ ids, remove: true });
    },
  );

  const list = (recurrences.data ?? []).filter(
    (r) => r.kind === kind && !r.canceledAt,
  );
  const suggested = (suggestions.data ?? []).filter((s) => s.kind === kind);
  const monthly = decimalOf(sumCents(list.map((r) => r.monthly)));

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-16 flex items-center gap-2 font-medium">
            <Repeat size={16} aria-hidden /> {copy.fixed}
          </h2>
          {list.length > 0 && (
            <p className="text-13 text-text-muted mt-0.5">
              <Money value={monthly} className="text-text font-medium" /> por
              mês
            </p>
          )}
        </div>
        <button
          type="button"
          className={SECONDARY}
          onClick={() => setModal({})}
          aria-label={copy.newFixed}
        >
          <Plus size={14} aria-hidden />
          Nova
        </button>
      </div>

      {recurrences.isPending ? (
        <Skeleton className="h-20 rounded-[20px]" />
      ) : list.length === 0 ? (
        <p className="text-13 text-text-muted">{copy.fixedHint}</p>
      ) : (
        <ul className="flex flex-col">
          {list.map((rec) => {
            const own = (history.data ?? []).filter(
              (t) => t.recurrenceId === rec.id,
            );
            // Pendentes (valor do mês ajustado) saem sempre; pagos só se pedir.
            const pendingOwn = own.filter((t) => t.status === "pending");
            const past = own.filter((t) => t.status !== "pending");
            const pastTotal = decimalOf(sumCents(past.map((t) => t.amount)));
            return (
            <li
              key={rec.id}
              className="border-border flex flex-wrap items-center gap-2 border-t py-2 first:border-t-0"
            >
              <Swatch color={rec.color} />
              <div className="min-w-0 flex-1">
                <p className="text-14 truncate">{rec.description}</p>
                <p className="text-12 text-text-muted truncate">
                  {rec.frequency === "monthly"
                    ? `todo dia ${Number(rec.startDate.slice(8, 10))}`
                    : rec.frequency === "weekly"
                      ? "toda semana"
                      : "todo ano"}
                  {rec.estimated ? " · estimado" : ""}
                </p>
              </div>
              <Money value={rec.amount} className="text-14" />
              <button
                type="button"
                className={ICON_BUTTON}
                onClick={() => setModal({ initial: rec })}
                aria-label={`Editar ${rec.description}`}
                title="Editar"
              >
                <Pencil size={14} aria-hidden />
              </button>
              <button
                type="button"
                className={cn(ICON_BUTTON, "hover:text-down")}
                onClick={() => {
                  setRemoving(removing === rec.id ? null : rec.id);
                  setWithHistory(false);
                }}
                aria-label={`Excluir ${rec.description}`}
                aria-expanded={removing === rec.id}
                title="Excluir"
              >
                <Trash2 size={14} aria-hidden />
              </button>
              {removing === rec.id && (
                <div className="border-down/40 bg-surface-sunken flex w-full flex-col gap-3 rounded-[18px] border p-4">
                  <div>
                    <p className="text-14 font-medium">
                      Excluir {rec.description}?
                    </p>
                    <p className="text-13 text-text-muted mt-0.5">
                      Ela sai de{" "}
                      {kind === "expense" ? "Contas a pagar" : "A receber"} e
                      da previsão, em todos os meses que ainda não foram{" "}
                      {kind === "expense" ? "pagos" : "recebidos"}.
                    </p>
                  </div>
                  {past.length > 0 && (
                    <Check
                      label={`Apagar também ${past.length === 1 ? "o lançamento já feito" : `os ${past.length} lançamentos já feitos`} dela`}
                      description={`Soma ${formatMoney(pastTotal)}. Deixe desmarcado para manter o histórico.`}
                      checked={withHistory}
                      onChange={setWithHistory}
                    />
                  )}
                  <FormError error={remove.error} />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={DANGER}
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate(
                          {
                            id: rec.id,
                            ids: [
                              ...pendingOwn,
                              ...(withHistory ? past : []),
                            ].map((t) => t.id),
                          },
                          { onSuccess: () => setRemoving(null) },
                        )
                      }
                    >
                      <Trash2 size={14} aria-hidden />
                      {remove.isPending ? "Excluindo…" : "Sim, excluir"}
                    </button>
                    <button
                      type="button"
                      className={GHOST}
                      onClick={() => setRemoving(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </li>
            );
          })}
        </ul>
      )}

      {suggested.length > 0 && (
        <div className="bg-surface-sunken rounded-[18px] p-3">
          <button
            type="button"
            className="text-13 press flex w-full items-center justify-between gap-2 font-medium"
            onClick={() => setShowSuggestions(!showSuggestions)}
            aria-expanded={showSuggestions}
          >
            <span className="flex items-center gap-2">
              <Sparkles size={14} aria-hidden />
              {suggested.length}{" "}
              {suggested.length === 1 ? "sugestão" : "sugestões"} do seu
              histórico
            </span>
            <ChevronDown
              size={16}
              aria-hidden
              className={cn(
                "transition-transform motion-reduce:transition-none",
                showSuggestions && "rotate-180",
              )}
            />
          </button>
          {showSuggestions && (
            <ul className="mt-2 flex flex-col gap-1">
              {suggested.map((s) => (
                <li
                  key={s.key}
                  className="text-13 flex items-center justify-between gap-2"
                >
                  <span className="min-w-0 truncate">
                    {s.description}{" "}
                    <span className="text-text-muted">
                      · {s.months} meses
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Money value={s.amount} />
                    <button
                      type="button"
                      className={GHOST}
                      onClick={() => setModal({ suggestion: s })}
                    >
                      Tornar fixa
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {modal && (
        <RecurrenceModal
          kind={kind}
          initial={modal.initial}
          suggestion={modal.suggestion}
          onClose={() => setModal(null)}
        />
      )}
    </Card>
  );
}

// ------------------------------------------------------------- categorias

function ByCategory({ kind, rows }: { kind: Kind; rows: Transaction[] }) {
  const categories = useCategories();
  const groups = useMemo(() => {
    const map = new Map<
      string,
      { name: string; color: number; cents: bigint }
    >();
    for (const row of rows) {
      const root = rootOf(row.categoryId, categories.data ?? []);
      const key = root?.id ?? "none";
      const entry = map.get(key) ?? {
        name: root?.name ?? "Sem categoria",
        color: root?.color ?? 7,
        cents: 0n,
      };
      entry.cents += signedCents(row);
      map.set(key, entry);
    }
    return [...map.values()]
      .filter((g) => g.cents > 0n)
      .sort((a, b) => (a.cents > b.cents ? -1 : 1));
  }, [rows, categories.data]);
  const total = groups.reduce((acc, g) => acc + g.cents, 0n);

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-16 font-medium">{COPY[kind].byCategory}</h2>
      {groups.length === 0 ? (
        <p className="text-13 text-text-muted">Nada neste mês ainda.</p>
      ) : (
        <>
          <div
            className="bg-surface-sunken flex h-3 gap-0.5 overflow-hidden rounded-full"
            aria-hidden
          >
            {groups.map((g) => (
              <div
                key={g.name}
                className="h-full"
                style={{
                  width: `${Number((g.cents * 1000n) / total) / 10}%`,
                  background: `var(--color-series-${g.color % 8})`,
                }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-2.5">
            {groups.map((g) => {
              const pct = Number((g.cents * 1000n) / total) / 10;
              return (
                <li
                  key={g.name}
                  className="text-13 flex items-center justify-between gap-3"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Swatch color={g.color} />
                    <span className="truncate">{g.name}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className="text-12 text-text-muted w-9 text-right tabular-nums"
                      data-sensitive
                    >
                      {pct.toLocaleString("pt-BR", {
                        maximumFractionDigits: 0,
                      })}
                      %
                    </span>
                    <Money value={decimalOf(g.cents)} className="font-medium" />
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------- lista do mês

const WEEKDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function dayHeading(day: string): string {
  const diff = daysUntil(today(), day);
  if (diff === 0) return "Hoje";
  if (diff === -1) return "Ontem";
  const weekday = WEEKDAY[new Date(`${day}T12:00:00`).getDay()];
  return `${weekday}, ${Number(day.slice(8, 10))} de ${MONTH_SHORT[Number(day.slice(5, 7)) - 1]}`;
}

function MonthList({
  kind,
  month,
  rows,
  loading,
  onAdd,
}: {
  kind: Kind;
  month: string;
  rows: Transaction[];
  loading: boolean;
  onAdd: () => void;
}) {
  const copy = COPY[kind];
  const categories = useCategories();
  const accounts = useAccounts();
  const cards = useCards();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const remove = useFinanceMutation((id: string) => deleteTransaction(id));

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    const list = q
      ? rows.filter((r) =>
          `${r.description} ${r.payee ?? ""}`
            .toLocaleLowerCase("pt-BR")
            .includes(q),
        )
      : rows;
    return [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [rows, query]);

  const days = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const row of filtered) {
      const list = map.get(row.date) ?? [];
      list.push(row);
      map.set(row.date, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const categoryOf = (id: string | null) =>
    (categories.data ?? []).find((c) => c.id === id);
  const whereOf = (row: Transaction) =>
    row.cardId
      ? (cards.data ?? []).find((c) => c.id === row.cardId)?.name
      : (accounts.data ?? []).find((a) => a.id === row.accountId)?.name;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-18 font-medium">
            {copy.list} em {monthLabel(month).split(" ")[0]}
          </h2>
          <p className="text-13 text-text-muted mt-0.5">
            Clique no lápis para corrigir ou na lixeira para excluir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Buscar</span>
            <Search
              size={15}
              className="text-text-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar"
              className={cn(FIELD, "h-9 w-48 pl-9")}
            />
          </label>
          <button type="button" className={PRIMARY_SM} onClick={onAdd}>
            <Plus size={14} strokeWidth={2.25} aria-hidden />
            {copy.add}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-[14px]" />
          ))}
        </div>
      ) : days.length === 0 ? (
        <div className="bg-surface-sunken flex flex-col items-center gap-3 rounded-[18px] px-4 py-8 text-center">
          <p className="text-14 font-medium">
            {query ? "Nada encontrado com essa busca." : copy.empty}
          </p>
          {!query && (
            <button type="button" className={PRIMARY_SM} onClick={onAdd}>
              <Plus size={14} aria-hidden />
              {copy.add}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {days.map(([day, list]) => (
            <section key={day}>
              <h3 className="text-12 text-text-muted mb-1 font-medium tracking-wide uppercase">
                {dayHeading(day)}
              </h3>
              <ul className="flex flex-col">
                {list.map((row) => {
                  const category = categoryOf(row.categoryId);
                  const root = rootOf(row.categoryId, categories.data ?? []);
                  const where = whereOf(row);
                  const asking = confirming === row.id;
                  return (
                    <li
                      key={row.id}
                      className="border-border flex items-center gap-3 border-t py-2.5 first:border-t-0"
                    >
                      <Swatch color={root?.color ?? 7} className="size-3" />
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => setEditing(row)}
                      >
                        <p className="text-14 truncate">
                          {row.description}
                          {row.installments && row.installments > 1 && (
                            <span className="text-text-muted tabular-nums">
                              {" "}
                              {row.installment}/{row.installments}
                            </span>
                          )}
                        </p>
                        <p className="text-12 text-text-muted truncate">
                          {category
                            ? root && root.id !== category.id
                              ? `${root.name} › ${category.name}`
                              : category.name
                            : "Sem categoria"}
                          {where ? ` · ${where}` : ""}
                        </p>
                      </button>
                      {row.status === "pending" && (
                        <Badge tone="warn">
                          {kind === "expense" ? "a pagar" : "a receber"}
                        </Badge>
                      )}
                      {row.negative && <Badge>estorno</Badge>}
                      <Money
                        value={row.amount}
                        signed={
                          row.negative
                            ? kind === "expense"
                              ? "in"
                              : "out"
                            : kind === "income"
                              ? "in"
                              : "out"
                        }
                        className="text-14 font-medium"
                      />
                      {asking ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            className={DANGER}
                            disabled={remove.isPending}
                            onClick={() =>
                              remove.mutate(row.id, {
                                onSuccess: () => setConfirming(null),
                              })
                            }
                          >
                            <Trash2 size={14} aria-hidden />
                            Excluir
                          </button>
                          <button
                            type="button"
                            className={GHOST}
                            onClick={() => setConfirming(null)}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center">
                          <button
                            type="button"
                            className={ICON_BUTTON}
                            onClick={() => setEditing(row)}
                            aria-label={`Editar ${row.description}`}
                            title="Editar"
                          >
                            <Pencil size={15} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className={cn(ICON_BUTTON, "hover:text-down")}
                            onClick={() =>
                              // Parcelado: o modal pergunta se exclui só esta ou a compra toda.
                              row.purchaseId
                                ? setEditing(row)
                                : setConfirming(row.id)
                            }
                            aria-label={`Excluir ${row.description}`}
                            title="Excluir"
                          >
                            <Trash2 size={15} aria-hidden />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Link href="/financas/lancamentos" className={GHOST}>
          Tabela completa com filtros
          <ArrowRight size={14} aria-hidden />
        </Link>
      </div>

      {editing && (
        <TransactionModal initial={editing} onClose={() => setEditing(null)} />
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ tela

export function FlowView({ kind }: { kind: Kind }) {
  const [month, setMonth] = useState(monthStartOf(today()));
  const [adding, setAdding] = useState<Partial<NewTransaction> | null>(null);
  const previous = shiftMonth(month, -1);
  const isCurrent = month === monthStartOf(today());
  const direction = kind === "income" ? "in" : "out";

  const current = useTransactions({ kind, from: month, to: monthEndOf(month) });
  const before = useTransactions({
    kind,
    from: previous,
    to: monthEndOf(previous),
  });
  const pending = useTransactions({ kind, status: "pending" });
  // No mês atual, olha três meses para trás para trazer o que ficou atrasado.
  const agenda = useAgenda(
    isCurrent ? shiftMonth(month, -3) : month,
    monthEndOf(month),
  );

  const rows = useMemo(() => current.data ?? [], [current.data]);

  const { open, settled } = useMemo(() => {
    const pendingIds = new Set((pending.data ?? []).map((t) => t.id));
    const rowIds = new Set(rows.map((t) => t.id));
    const items = (agenda.data?.items ?? []).filter(
      (i) =>
        i.direction === direction &&
        // Lançamento avulso só entra se for do tipo da tela (nada de transferência).
        (i.kind !== "transaction" ||
          pendingIds.has(i.refId) ||
          rowIds.has(i.refId)),
    );
    return {
      open: items.filter(
        (i) => i.status !== "paid" && (i.date >= month || i.status === "overdue"),
      ),
      settled: items.filter((i) => i.status === "paid" && i.date >= month),
    };
  }, [agenda.data, pending.data, rows, direction, month]);

  const paid = rows
    .filter((r) => r.status !== "pending")
    .reduce((acc, r) => acc + signedCents(r), 0n);
  const openCents = sumCents(open.map((i) => i.amount));
  const last = (before.data ?? []).reduce(
    (acc, r) => acc + signedCents(r),
    0n,
  );

  const add = () => setAdding({ kind });
  const addBill = () => setAdding({ kind, status: "pending" });

  return (
    <div className="gap-gutter grid grid-cols-1 lg:grid-cols-12">
      <div className="lg:col-span-12">
        <Summary
          kind={kind}
          month={month}
          setMonth={setMonth}
          paid={paid}
          open={openCents}
          before={last}
          loading={current.isPending || agenda.isPending}
          onAdd={add}
          onAddBill={addBill}
        />
      </div>

      <div className="gap-gutter flex flex-col lg:col-span-7">
        <ToSettle
          kind={kind}
          open={open}
          settled={settled}
          loading={agenda.isPending}
          onAddBill={addBill}
        />
        <MonthList
          kind={kind}
          month={month}
          rows={rows}
          loading={current.isPending}
          onAdd={add}
        />
      </div>

      <div className="gap-gutter flex flex-col lg:col-span-5">
        <ByCategory kind={kind} rows={rows} />
        <FixedList kind={kind} />
      </div>

      {adding && (
        <TransactionModal defaults={adding} onClose={() => setAdding(null)} />
      )}
    </div>
  );
}

/** Header só com importar: lançar fica em destaque dentro da página. */
export function FlowActions() {
  return <ImportAction />;
}
