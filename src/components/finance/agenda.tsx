"use client";

import { ArrowDownLeft, ArrowUpRight, CalendarDays, Check as CheckIcon, Plus, Repeat, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";

import {
  Badge,
  Check,
  DANGER,
  FREQUENCY_LABEL,
  FormError,
  GHOST,
  METHOD_LABEL,
  Modal,
  Money,
  MoneyInput,
  PastStartWarning,
  startsInPast,
  PRIMARY,
  SECONDARY,
  Select,
  Swatch,
  TextInput,
  brDate,
  fromField,
  monthEndOf,
  monthLabel,
  monthStartOf,
  shiftMonth,
  toField,
  today,
} from "@/components/finance/kit";
import { CategoryOptions, TransactionModal } from "@/components/finance/TransactionModal";
import { Card } from "@/components/ui/Card";
import { FullScreenCalendar } from "@/components/ui/FullScreenCalendar";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { useAccounts, useAgenda, useCards, useCategories, useFinanceMutation, useRecurrences, useSuggestions, useTransactions } from "@/hooks/finance-queries";
import { cancelRecurrence, createRecurrence, realizeRecurrence, updateRecurrence } from "@/lib/api/finance";
import { cn } from "@/lib/cn";
import type { AgendaItem, Frequency, NewRecurrence, PaymentMethod, Recurrence, RecurrenceKind, RecurrenceSuggestion } from "@/types/finance";

const STATUS: Record<AgendaItem["status"], { text: string; tone: "muted" | "up" | "down" | "warn" }> = {
  paid: { text: "liquidado", tone: "up" },
  pending: { text: "pendente", tone: "warn" },
  overdue: { text: "vencido", tone: "down" },
  auto: { text: "débito automático", tone: "muted" },
};

export function RealizeModal({ item, onClose }: { item: AgendaItem; onClose: () => void }) {
  const [amount, setAmount] = useState(toField(item.amount));
  const [date, setDate] = useState(item.occurrence && item.occurrence < today() ? item.occurrence : today());
  const [error, setError] = useState<string | null>(null);
  const realize = useFinanceMutation((body: { occurrence: string; amount?: string; date?: string }) => realizeRecurrence(item.refId, body));
  return (
    <Modal title={item.direction === "in" ? `Recebi: ${item.label}` : `Paguei: ${item.label}`} onClose={onClose} width={460}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || !/[1-9]/.test(value)) return setError("Informe o valor.");
          realize.mutate({ occurrence: item.occurrence!, amount: value, date }, { onSuccess: onClose });
        }}
      >
        <p className="text-13 text-text-muted">Vira um lançamento efetivado e sai da previsão. Ajuste o valor se a conta veio diferente.</p>
        <MoneyInput label="Valor" value={amount} onChange={setAmount} autoFocus />
        <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <FormError error={error ?? realize.error} />
        <button type="submit" className={cn(PRIMARY, "self-end")} disabled={realize.isPending}>
          Confirmar
        </button>
      </form>
    </Modal>
  );
}

/** Calendar and list share one month, so navigating either moves both. */
export function AgendaView() {
  const [month, setMonth] = useState(monthStartOf(today()));
  return (
    <div className="gap-gutter flex flex-col">
      <AgendaCalendar month={month} onMonth={setMonth} />
      <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
        <div className="lg:col-span-6">
          <AgendaCard month={month} onMonth={setMonth} />
        </div>
        <div className="lg:col-span-4">
          <RecurrencesCard />
        </div>
      </div>
    </div>
  );
}

function EntryIcon({ item, size }: { item: AgendaItem; size: number }) {
  if (item.status === "paid") return <CheckIcon size={size} strokeWidth={2.5} className="text-text-muted shrink-0" aria-label="pago" />;
  if (item.status === "overdue") return <TriangleAlert size={size} strokeWidth={2.5} className="text-down shrink-0" aria-label="vencido" />;
  return item.direction === "in" ? (
    <ArrowDownLeft size={size} strokeWidth={2.5} className="text-up shrink-0" aria-label="a receber" />
  ) : (
    <ArrowUpRight size={size} strokeWidth={2.5} className="text-text-muted shrink-0" aria-label="a pagar" />
  );
}

/**
 * Read-only month view of what comes in and goes out. No actions here: the
 * list below the calendar is where things get paid or edited.
 */
export function AgendaCalendar({ month, onMonth }: { month: string; onMonth: (month: string) => void }) {
  const now = today();
  const query = useAgenda(month, monthEndOf(month));
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked && picked.slice(0, 7) === month.slice(0, 7) ? picked : month.slice(0, 7) === now.slice(0, 7) ? now : null;

  const byDay = new Map<string, AgendaItem[]>();
  for (const item of query.data?.items ?? []) {
    const list = byDay.get(item.date) ?? [];
    list.push(item);
    byDay.set(item.date, list);
  }
  const dayItems = selected ? (byDay.get(selected) ?? []) : [];

  const move = (next: string) => {
    setPicked(null);
    onMonth(next);
  };

  return (
    <Card className="flex flex-col gap-4">
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <FullScreenCalendar
          month={month}
          today={now}
          selected={selected}
          onSelect={setPicked}
          onPrevious={() => move(shiftMonth(month, -1))}
          onNext={() => move(shiftMonth(month, 1))}
          onToday={() => move(monthStartOf(now))}
          aside={
            query.data && (
              <div className="text-13 flex flex-wrap gap-x-5 gap-y-1">
                <span className="text-text-muted">
                  A receber <Money value={query.data.totals.in} signed="in" />
                </span>
                <span className="text-text-muted">
                  A pagar <Money value={query.data.totals.out} signed="out" className="text-text" />
                </span>
              </div>
            )
          }
          renderDay={(day) => {
            const items = byDay.get(day) ?? [];
            if (query.isPending) return day === now ? <Skeleton className="h-5 rounded-full" /> : null;
            return (
              <>
                {items.slice(0, 2).map((item) => (
                  <span
                    key={item.id}
                    className={cn(
                      "text-11 bg-surface-sunken border-border flex items-center gap-1 rounded-[8px] border px-1.5 py-1",
                      item.status === "paid" && "text-text-muted",
                      item.status === "overdue" && "border-down/40",
                    )}
                  >
                    <EntryIcon item={item} size={11} />
                    <span className={cn("min-w-0 flex-1 truncate", item.status === "paid" && "line-through")}>{item.label}</span>
                    <Money value={item.amount} signed={item.direction} tone={item.status !== "paid"} className="hidden xl:inline" />
                  </span>
                ))}
                {items.length > 2 && <span className="text-11 text-text-muted px-1 tabular-nums">+ {items.length - 2} mais</span>}
              </>
            );
          }}
          renderMarks={(day) => (byDay.get(day) ?? []).slice(0, 3).map((item) => <EntryIcon key={item.id} item={item} size={10} />)}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-12 text-text-muted">
        <span className="inline-flex items-center gap-1"><ArrowDownLeft size={12} strokeWidth={2.5} className="text-up" aria-hidden /> a receber</span>
        <span className="inline-flex items-center gap-1"><ArrowUpRight size={12} strokeWidth={2.5} aria-hidden /> a pagar</span>
        <span className="inline-flex items-center gap-1"><CheckIcon size={12} strokeWidth={2.5} aria-hidden /> já pago ou recebido</span>
        <span className="inline-flex items-center gap-1"><TriangleAlert size={12} strokeWidth={2.5} className="text-down" aria-hidden /> vencido</span>
      </div>

      {selected && (
        <div className="border-border border-t pt-4">
          <h3 className="text-14 mb-2 font-medium">
            {Number(selected.slice(8, 10))} de {monthLabel(selected).split(" de ")[0]}
            {selected === now && <span className="text-text-muted font-normal"> · hoje</span>}
          </h3>
          {dayItems.length === 0 ? (
            <p className="text-13 text-text-muted">Nada vence neste dia.</p>
          ) : (
            <ul className="flex flex-col">
              {dayItems.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-1.5">
                  <EntryIcon item={item} size={14} />
                  <span className={cn("text-14 min-w-0 flex-1 truncate", item.status === "paid" && "text-text-muted line-through")}>{item.label}</span>
                  <Badge tone={STATUS[item.status].tone}>{STATUS[item.status].text}</Badge>
                  <Money value={item.amount} signed={item.direction} className="text-14 font-medium" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

export function AgendaCard({ month, onMonth: setMonth }: { month: string; onMonth: (month: string) => void }) {
  const query = useAgenda(month, monthEndOf(month));
  const pendingTx = useTransactions({ status: "pending" });
  const [realizing, setRealizing] = useState<AgendaItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId ? pendingTx.data?.find((t) => t.id === editingId) : undefined;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className={SECONDARY} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mês anterior">
            ‹
          </button>
          <h2 className="text-16 min-w-[170px] text-center font-medium first-letter:uppercase">{monthLabel(month)}</h2>
          <button type="button" className={SECONDARY} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Próximo mês">
            ›
          </button>
        </div>
        {query.data && (
          <div className="text-13 flex flex-wrap gap-x-5 gap-y-1">
            <span className="text-text-muted">
              A receber <Money value={query.data.totals.in} signed="in" />
            </span>
            <span className="text-text-muted">
              A pagar <Money value={query.data.totals.out} signed="out" />
            </span>
            {/[1-9]/.test(query.data.totals.overdue) && (
              <span className="text-down">
                Vencido a pagar <Money value={query.data.totals.overdue} tone={false} />
              </span>
            )}
          </div>
        )}
      </div>

      {query.isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-[14px]" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Nada neste mês" description="Contas pendentes, recorrências, faturas e parcelas de dívidas aparecem aqui pela data de vencimento." />
      ) : (
        <ol className="flex flex-col">
          {query.data.items.map((item, index) => {
            const newDay = index === 0 || query.data.items[index - 1]!.date !== item.date;
            return (
              <li key={item.id} className={cn("flex items-center gap-4 py-2", newDay && index > 0 && "border-border border-t")}>
                <span className={cn("text-13 w-12 shrink-0 tabular-nums", newDay ? "text-text font-medium" : "invisible")}>{brDate(item.date).slice(0, 5)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-14 truncate">{item.label}</p>
                  <p className="text-12 text-text-muted flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS[item.status].tone}>{STATUS[item.status].text}</Badge>
                    {item.kind === "recurrence" && <span>recorrente{item.estimated ? " · valor estimado" : ""}</span>}
                    {item.kind === "invoice" && <span>fatura do cartão</span>}
                    {item.kind === "debt" && <span>parcela de dívida</span>}
                    {item.accountName && <span>· {item.accountName}</span>}
                  </p>
                </div>
                <Money value={item.amount} signed={item.direction} className="text-14 font-medium" />
                <div className="w-28 shrink-0 text-right">
                  {item.kind === "recurrence" && item.status !== "paid" && (
                    <button type="button" className={GHOST} onClick={() => setRealizing(item)}>
                      <CheckIcon size={14} aria-hidden />
                      {item.direction === "in" ? "Recebi" : "Paguei"}
                    </button>
                  )}
                  {item.kind === "transaction" && item.status !== "paid" && (
                    <button type="button" className={GHOST} onClick={() => setEditingId(item.refId)}>
                      Abrir
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {realizing && <RealizeModal item={realizing} onClose={() => setRealizing(null)} />}
      {editing && <TransactionModal initial={editing} onClose={() => setEditingId(null)} />}
    </Card>
  );
}

// -------------------------------------------------------------- recorrências

export function RecurrenceModal({
  onClose,
  initial,
  suggestion,
  kind: presetKind,
}: {
  onClose: () => void;
  initial?: Recurrence;
  suggestion?: RecurrenceSuggestion;
  kind?: RecurrenceKind;
}) {
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const liveAccounts = (accounts.data ?? []).filter((a) => !a.archivedAt);
  const liveCards = (cards.data ?? []).filter((c) => !c.archivedAt);
  const now = today();
  const [kind, setKind] = useState<RecurrenceKind>(initial?.kind ?? suggestion?.kind ?? presetKind ?? "expense");
  const [description, setDescription] = useState(initial?.description ?? suggestion?.description ?? "");
  const [amount, setAmount] = useState(toField(initial?.amount ?? suggestion?.amount));
  const [estimated, setEstimated] = useState(initial?.estimated ?? false);
  const [frequency, setFrequency] = useState<Frequency>(initial?.frequency ?? suggestion?.frequency ?? "monthly");
  const [startDate, setStartDate] = useState(initial?.startDate ?? suggestion?.startDate ?? now);
  const [endDate, setEndDate] = useState(initial?.endDate ?? "");
  const [payWith, setPayWith] = useState<"account" | "card">(initial?.cardId || suggestion?.cardId ? "card" : "account");
  const [accountId, setAccountId] = useState(initial?.accountId ?? suggestion?.accountId ?? liveAccounts[0]?.id ?? "");
  const [cardId, setCardId] = useState(initial?.cardId ?? suggestion?.cardId ?? liveCards[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? suggestion?.categoryId ?? "");
  const [method, setMethod] = useState<PaymentMethod | "">(initial?.method ?? "");
  const [subscription, setSubscription] = useState(initial?.subscription ?? false);
  const [autoDebit, setAutoDebit] = useState(initial?.autoDebit ?? false);
  const [scope, setScope] = useState<"all" | "next">("all");
  const [from, setFrom] = useState(now);
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation((body: NewRecurrence & { from?: string }) => (initial ? updateRecurrence(initial.id, body) : createRecurrence(body)));
  const cancel = useFinanceMutation(() => cancelRecurrence(initial!.id));
  // Só na criação: editar uma conta antiga com início no passado é normal.
  const pastStart = !initial && startsInPast(startDate);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pastOk, setPastOk] = useState("");

  return (
    <Modal title={initial ? (kind === "income" ? "Editar receita fixa" : kind === "investment" ? "Editar aporte programado" : "Editar conta fixa") : kind === "income" ? "Nova receita fixa" : kind === "investment" ? "Novo aporte programado" : "Nova despesa fixa"} onClose={onClose} width={600}>
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || !/[1-9]/.test(value)) return setError("Informe o valor.");
          if (pastStart && pastOk !== startDate) {
            setPastOk(startDate);
            return setError("Confira a data da primeira ocorrência. Se estiver certa mesmo, clique em salvar de novo.");
          }
          const usesCard = kind === "expense" && payWith === "card";
          save.mutate(
            {
              kind,
              description: description.trim(),
              amount: value,
              estimated,
              frequency,
              startDate,
              endDate: endDate || null,
              accountId: usesCard ? null : accountId || null,
              cardId: usesCard ? cardId || null : null,
              categoryId: kind === "investment" ? null : categoryId || null,
              method: usesCard ? "credit" : method || null,
              subscription,
              autoDebit,
              ...(initial && scope === "next" ? { from } : {}),
            },
            { onSuccess: onClose },
          );
        }}
      >
        <Select label="Tipo" value={kind} onChange={(v) => setKind(v as RecurrenceKind)}>
          <option value="expense">Conta a pagar</option>
          <option value="income">Valor a receber</option>
          <option value="investment">Aporte programado</option>
        </Select>
        <TextInput label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={140} placeholder="Aluguel, salário, Netflix" />
        <MoneyInput label="Valor" value={amount} onChange={setAmount} />
        <Select label="Frequência" value={frequency} onChange={(v) => setFrequency(v as Frequency)}>
          {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map((f) => (
            <option key={f} value={f}>
              {FREQUENCY_LABEL[f]}
            </option>
          ))}
        </Select>
        <TextInput label="Primeira ocorrência" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        <TextInput label="Termina em (opcional)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        {pastStart && (
          <div className="sm:col-span-2">
            <PastStartWarning start={startDate} onFix={setStartDate} />
          </div>
        )}
        {kind === "expense" && (
          <Select label="Paga com" value={payWith} onChange={(v) => setPayWith(v as "account" | "card")}>
            <option value="account">Conta</option>
            <option value="card">Cartão de crédito</option>
          </Select>
        )}
        {kind === "expense" && payWith === "card" ? (
          <Select label="Cartão" value={cardId} onChange={setCardId}>
            {liveCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        ) : (
          <Select label="Conta" value={accountId} onChange={setAccountId}>
            <option value="">Nenhuma</option>
            {liveAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
        {kind !== "investment" && (
          <Select label="Categoria" value={categoryId} onChange={setCategoryId}>
            <CategoryOptions categories={categories.data ?? []} kind={kind === "income" ? "income" : "expense"} />
          </Select>
        )}
        {!(kind === "expense" && payWith === "card") && (
          <Select label="Forma" value={method} onChange={(v) => setMethod(v as PaymentMethod | "")}>
            <option value="">Não informada</option>
            {(Object.keys(METHOD_LABEL) as PaymentMethod[])
              .filter((m) => m !== "credit")
              .map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
          </Select>
        )}
        <div className="flex flex-col gap-3 sm:col-span-2">
          <Check label="Valor estimado" description="Conta de luz, de água: muda todo mês. A previsão marca como estimativa." checked={estimated} onChange={setEstimated} />
          {kind === "expense" && <Check label="É uma assinatura" description="Entra no custo mensal e anual das assinaturas." checked={subscription} onChange={setSubscription} />}
          {kind !== "income" && <Check label="Débito automático" checked={autoDebit} onChange={setAutoDebit} />}
        </div>
        {initial && (
          <div className="flex flex-col gap-3 sm:col-span-2">
            <Select label="Aplicar a" value={scope} onChange={(v) => setScope(v as "all" | "next")}>
              <option value="all">Todas as ocorrências</option>
              <option value="next">Esta e as próximas (o histórico fica como está)</option>
            </Select>
            {scope === "next" && <TextInput label="A partir de" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}
          </div>
        )}
        <div className="sm:col-span-2">
          <FormError error={error ?? save.error ?? cancel.error} />
        </div>
        <div className="flex items-center justify-between sm:col-span-2">
          {initial && confirmCancel ? (
            <div className="flex items-center gap-2">
              <button type="button" className={DANGER} disabled={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: onClose })}>
                <Trash2 size={14} aria-hidden />
                Sim, excluir
              </button>
              <button type="button" className={GHOST} onClick={() => setConfirmCancel(false)}>
                Cancelar
              </button>
            </div>
          ) : initial ? (
            <button type="button" className={DANGER} onClick={() => setConfirmCancel(true)}>
              <Trash2 size={14} aria-hidden />
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className={PRIMARY} disabled={save.isPending}>
            Salvar
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function RecurrencesCard() {
  const query = useRecurrences();
  const agenda = useAgenda(monthStartOf(today()), monthEndOf(today()));
  const suggestions = useSuggestions();
  const [modal, setModal] = useState<{ initial?: Recurrence; suggestion?: RecurrenceSuggestion } | null>(null);
  const live = (query.data ?? []).filter((r) => !r.canceledAt);
  const subs = agenda.data?.subscriptions;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-16 font-medium">Recorrências e assinaturas</h2>
        <button type="button" className={SECONDARY} onClick={() => setModal({})}>
          <Plus size={14} aria-hidden />
          Nova
        </button>
      </div>

      {subs && subs.count > 0 && (
        <div className="bg-surface-sunken grid grid-cols-2 gap-3 rounded-[18px] p-4">
          <div>
            <p className="text-12 text-text-muted">Assinaturas por mês</p>
            <p className="text-18 font-semibold">
              <Money value={subs.monthly} />
            </p>
          </div>
          <div>
            <p className="text-12 text-text-muted">Por ano</p>
            <p className="text-18 font-semibold">
              <Money value={subs.yearly} />
            </p>
          </div>
          {subs.renewals.length > 0 && (
            <p className="text-12 text-text-muted col-span-2">
              Renovam em 15 dias: {subs.renewals.map((r) => `${r.description} (${brDate(r.next).slice(0, 5)})`).join(", ")}
            </p>
          )}
        </div>
      )}

      {query.isPending ? (
        <Skeleton className="h-40 rounded-[20px]" />
      ) : live.length === 0 ? (
        <EmptyState icon={Repeat} title="Nenhuma recorrência" description="Salário, aluguel, contas fixas, assinaturas e aportes mensais: cadastre uma vez e a previsão usa todo mês." />
      ) : (
        <ul className="flex flex-col">
          {live.map((rec) => (
            <li key={rec.id}>
              <button type="button" onClick={() => setModal({ initial: rec })} className="hover:bg-surface-sunken -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[14px] px-2 py-2 text-left">
                <Swatch color={rec.color} />
                <div className="min-w-0 flex-1">
                  <p className="text-14 flex items-center gap-2 truncate">
                    {rec.description}
                    {rec.subscription && <Badge>assinatura</Badge>}
                    {rec.increased && (
                      <Badge tone="warn">
                        <TriangleAlert size={10} aria-hidden className="me-1" />
                        cobrou mais
                      </Badge>
                    )}
                  </p>
                  <p className="text-12 text-text-muted truncate">
                    {FREQUENCY_LABEL[rec.frequency]} · próxima {brDate(rec.next).slice(0, 5)}
                    {rec.accountName ? ` · ${rec.accountName}` : rec.cardName ? ` · ${rec.cardName}` : ""}
                    {rec.frequency !== "monthly" && (
                      <>
                        {" "}
                        · <Money value={rec.monthly} tone={false} />
                        /mês
                      </>
                    )}
                  </p>
                </div>
                <Money value={rec.amount} signed={rec.kind === "income" ? "in" : "out"} className="text-14" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {(suggestions.data ?? []).length > 0 && (
        <div className="border-border border-t pt-4">
          <h3 className="text-14 flex items-center gap-2 font-medium">
            <Sparkles size={16} aria-hidden /> Parece recorrente
          </h3>
          <p className="text-12 text-text-muted mt-1">Mesma descrição em vários meses. Confirme para incluir na previsão.</p>
          <ul className="mt-2 flex flex-col gap-1">
            {suggestions.data!.map((s) => (
              <li key={s.key} className="text-13 flex items-center justify-between gap-3">
                <span className="truncate">
                  {s.description} <span className="text-text-muted">· {s.months} meses · dia {s.day}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Money value={s.amount} />
                  <button type="button" className={GHOST} onClick={() => setModal({ suggestion: s })}>
                    Incluir
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {modal && <RecurrenceModal initial={modal.initial} suggestion={modal.suggestion} onClose={() => setModal(null)} />}
    </Card>
  );
}
