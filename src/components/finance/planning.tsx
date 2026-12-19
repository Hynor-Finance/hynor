"use client";

import { ArrowRightLeft, Landmark, Pause, PiggyBank, Play, Plus, ShieldCheck, Target, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  Badge,
  Bar,
  Check,
  DANGER,
  centsOf,
  decimalOf,
  DEBT_KIND_LABEL,
  FormError,
  GHOST,
  Modal,
  Money,
  MoneyInput,
  PRIMARY,
  SECONDARY,
  Select,
  TextInput,
  brDate,
  fromField,
  monthLabel,
  monthStartOf,
  percentOf,
  shiftMonth,
  toField,
  today,
} from "@/components/finance/kit";
import { CategoryOptions } from "@/components/finance/TransactionModal";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { useAccounts, useBudgets, useCategories, useDebtSimulation, useDebts, useFinanceMutation, useGoals } from "@/hooks/finance-queries";
import {
  contributeGoal,
  createDebt,
  createGoal,
  createTransaction,
  deleteBudget,
  deleteDebt,
  deleteGoal,
  moveBudget,
  saveBudget,
  updateDebt,
  updateGoal,
} from "@/lib/api/finance";
import { cn } from "@/lib/cn";
import type { BudgetItem, Debt, DebtKind, Goal, NewDebt, NewGoal } from "@/types/finance";

// ---------------------------------------------------------------- orçamentos

function BudgetModal({ onClose, initial }: { onClose: () => void; initial?: BudgetItem }) {
  const categories = useCategories();
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [overall, setOverall] = useState(initial ? initial.categoryId === null : false);
  const [amount, setAmount] = useState(toField(initial?.planned));
  const [rollover, setRollover] = useState(initial?.rollover ?? false);
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation(saveBudget);
  const remove = useFinanceMutation(() => deleteBudget(initial!.budgetId));
  return (
    <Modal title={initial ? `Orçamento de ${initial.categoryName}` : "Novo orçamento"} onClose={onClose} width={480}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || !/[1-9]/.test(value)) return setError("Informe o limite mensal.");
          if (!overall && !categoryId) return setError("Escolha a categoria.");
          save.mutate({ categoryId: overall ? null : categoryId, amount: value, rollover }, { onSuccess: onClose });
        }}
      >
        {!initial && <Check label="Limite geral do mês (todas as despesas)" checked={overall} onChange={setOverall} />}
        {!overall && (
          <Select label="Categoria" value={categoryId} onChange={setCategoryId} disabled={Boolean(initial)} hint="Na categoria principal, as subcategorias somam junto.">
            <CategoryOptions categories={categories.data ?? []} kind="expense" />
          </Select>
        )}
        <MoneyInput label="Limite mensal" value={amount} onChange={setAmount} autoFocus />
        <Check label="Sobra passa para o mês seguinte" checked={rollover} onChange={setRollover} />
        <FormError error={error ?? save.error ?? remove.error} />
        <div className="flex items-center justify-between">
          {initial ? (
            <button type="button" className={DANGER} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>
              <Trash2 size={14} aria-hidden />
              Remover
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

function MoveModal({ items, onClose }: { items: BudgetItem[]; onClose: () => void }) {
  const [fromId, setFromId] = useState(items[0]?.budgetId ?? "");
  const [toId, setToId] = useState(items[1]?.budgetId ?? "");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const move = useFinanceMutation(moveBudget);
  return (
    <Modal title="Realocar limite" onClose={onClose} width={480}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || fromId === toId) return setError("Escolha duas categorias diferentes e um valor.");
          move.mutate({ fromId, toId, amount: value }, { onSuccess: onClose });
        }}
      >
        <Select label="Tirar de" value={fromId} onChange={setFromId}>
          {items.map((b) => (
            <option key={b.budgetId} value={b.budgetId}>
              {b.categoryName}
            </option>
          ))}
        </Select>
        <Select label="Colocar em" value={toId} onChange={setToId}>
          {items.map((b) => (
            <option key={b.budgetId} value={b.budgetId}>
              {b.categoryName}
            </option>
          ))}
        </Select>
        <MoneyInput label="Valor" value={amount} onChange={setAmount} />
        <FormError error={error ?? move.error} />
        <button type="submit" className={cn(PRIMARY, "self-end")} disabled={move.isPending}>
          Realocar
        </button>
      </form>
    </Modal>
  );
}

export function BudgetsSection() {
  const [month, setMonth] = useState(monthStartOf(today()));
  const query = useBudgets(month);
  const [modal, setModal] = useState<{ kind: "edit"; item?: BudgetItem } | { kind: "move" } | null>(null);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-16 me-2 font-medium">Orçamentos</h2>
          <button type="button" className={SECONDARY} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mês anterior">
            ‹
          </button>
          <span className="text-14 min-w-[140px] text-center first-letter:uppercase">{monthLabel(month)}</span>
          <button type="button" className={SECONDARY} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Próximo mês">
            ›
          </button>
        </div>
        <div className="flex gap-2">
          {(query.data?.items.length ?? 0) > 1 && (
            <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "move" })}>
              <ArrowRightLeft size={14} aria-hidden />
              Realocar
            </button>
          )}
          <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "edit" })}>
            <Plus size={14} aria-hidden />
            Novo limite
          </button>
        </div>
      </div>

      {query.isPending ? (
        <Skeleton className="h-48 rounded-[20px]" />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={PiggyBank} title="Nenhum limite definido" description="Defina quanto quer gastar por categoria no mês. O painel acompanha o ritmo e avisa antes de estourar." />
      ) : (
        <ul className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
          {query.data.items.map((b) => {
            const over = b.remaining.startsWith("-");
            const pct = b.usedPercent ?? 0;
            return (
              <li key={b.budgetId}>
                <button type="button" onClick={() => setModal({ kind: "edit", item: b })} className="w-full text-left">
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="text-14 flex items-center gap-2 font-medium">
                      {b.categoryName}
                      {b.essential ? <Badge>essencial</Badge> : <Badge>discricionária</Badge>}
                      {b.rollover && /[1-9]/.test(b.carried) && <Badge tone="up">+ sobra anterior</Badge>}
                    </span>
                    <span className="text-13 tabular-nums" data-sensitive>
                      {Math.round(pct)}%
                    </span>
                  </div>
                  <Bar percent={pct} tone={over ? "down" : b.atRisk ? "warn" : "up"} />
                  <div className="text-12 text-text-muted mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5">
                    <span>
                      Gasto <Money value={b.spent} className="text-text" />
                    </span>
                    <span>
                      Limite <Money value={b.planned} className="text-text" />
                      {/[1-9]/.test(b.carried) && (
                        <>
                          {" "}
                          + <Money value={b.carried} />
                        </>
                      )}
                    </span>
                    <span>
                      Pendente <Money value={b.pending} />
                    </span>
                    <span className={over ? "text-down" : ""}>
                      {over ? "Excedido " : "Resta "}
                      <Money value={b.remaining.replace("-", "")} tone={false} />
                    </span>
                    <span>
                      Previsão do mês <Money value={b.forecast} />
                    </span>
                    {b.dailyAllowance && (
                      <span>
                        <Money value={b.dailyAllowance} />
                        /dia até o fim do mês
                      </span>
                    )}
                    <span>
                      Mês passado até hoje <Money value={b.previousSameDay} />
                    </span>
                    <span>
                      Média 3 meses <Money value={b.average3} />
                    </span>
                  </div>
                  {b.atRisk && <p className={cn("text-12 mt-1", over ? "text-down" : "text-warn")}>{over ? "Limite excedido." : "No ritmo atual, o mês fecha acima do limite."}</p>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {query.data && query.data.unbudgeted.filter((u) => /[1-9]/.test(u.total)).length > 0 && (
        <div className="border-border border-t pt-4">
          <h3 className="text-13 text-text-muted mb-2 font-medium">Gastos sem limite definido neste mês</h3>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {query.data.unbudgeted
              .filter((u) => /[1-9]/.test(u.total))
              .map((u) => (
                <li key={u.categoryId ?? "none"} className="text-13">
                  {u.categoryName} <Money value={u.total} className="text-text-muted" />
                </li>
              ))}
          </ul>
        </div>
      )}

      {modal?.kind === "edit" && <BudgetModal initial={modal.item} onClose={() => setModal(null)} />}
      {modal?.kind === "move" && query.data && <MoveModal items={query.data.items} onClose={() => setModal(null)} />}
    </Card>
  );
}

// --------------------------------------------------------------------- metas

function GoalModal({ onClose, initial, emergency }: { onClose: () => void; initial?: Goal; emergency?: boolean }) {
  const isReserve = initial ? initial.kind === "emergency" : Boolean(emergency);
  const [name, setName] = useState(initial?.name ?? (isReserve ? "Reserva de emergência" : ""));
  const [target, setTarget] = useState(toField(initial?.target));
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? "");
  const [months, setMonths] = useState(String(initial?.months ?? 6));
  const [priority, setPriority] = useState(String(initial?.priority ?? 2));
  const [monthly, setMonthly] = useState(toField(initial?.monthlyContribution));
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation((body: NewGoal) => (initial ? updateGoal(initial.id, body) : createGoal(body)));
  const remove = useFinanceMutation(() => deleteGoal(initial!.id));
  return (
    <Modal title={initial ? `Editar ${initial.name}` : isReserve ? "Reserva de emergência" : "Nova meta"} onClose={onClose} width={520}>
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const t = target ? fromField(target) : null;
          const m = monthly ? fromField(monthly) : null;
          if (!isReserve && (!t || !/[1-9]/.test(t))) return setError("Informe o valor-alvo.");
          save.mutate(
            {
              kind: isReserve ? "emergency" : "goal",
              name: name.trim(),
              target: isReserve ? null : t,
              targetDate: targetDate || null,
              months: isReserve ? Number(months) : null,
              priority: Number(priority),
              monthlyContribution: m && /[1-9]/.test(m) ? m : null,
            },
            { onSuccess: onClose },
          );
        }}
      >
        <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} className="sm:col-span-2" autoFocus />
        {isReserve ? (
          <Select label="Meses de despesas essenciais" value={months} onChange={setMonths} hint="O alvo é este número × o custo essencial médio.">
            {[3, 4, 6, 9, 12, 18, 24].map((n) => (
              <option key={n} value={n}>
                {n} meses
              </option>
            ))}
          </Select>
        ) : (
          <MoneyInput label="Valor-alvo" value={target} onChange={setTarget} />
        )}
        <TextInput label="Prazo (opcional)" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        <MoneyInput label="Aporte mensal planejado" value={monthly} onChange={setMonthly} />
        <Select label="Prioridade" value={priority} onChange={setPriority}>
          <option value="1">Alta</option>
          <option value="2">Média</option>
          <option value="3">Baixa</option>
        </Select>
        <div className="sm:col-span-2">
          <FormError error={error ?? save.error ?? remove.error} />
        </div>
        <div className="flex items-center justify-between sm:col-span-2">
          {initial ? (
            <button type="button" className={DANGER} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>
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

function ContributionModal({ goal, unallocated, onClose }: { goal: Goal; unallocated: string; onClose: () => void }) {
  const [amount, setAmount] = useState(toField(goal.monthlyContribution));
  const [withdraw, setWithdraw] = useState(false);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation((body: { date: string; amount: string; negative: boolean; note?: string | null }) => contributeGoal(goal.id, body));
  return (
    <Modal title={`Movimentar ${goal.name}`} onClose={onClose} width={460}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || !/[1-9]/.test(value)) return setError("Informe o valor.");
          save.mutate({ date, amount: value, negative: withdraw, note: note.trim() || null }, { onSuccess: onClose });
        }}
      >
        <p className="text-13 text-text-muted">
          Reserva parte do dinheiro que já está nas contas para esta meta. Livre para destinar: <Money value={unallocated} tone />. O mesmo real não
          financia duas metas.
        </p>
        <Check label="É uma retirada" checked={withdraw} onChange={setWithdraw} />
        <MoneyInput label="Valor" value={amount} onChange={setAmount} autoFocus />
        <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextInput label="Observação" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        <FormError error={error ?? save.error} />
        <button type="submit" className={cn(PRIMARY, "self-end")} disabled={save.isPending}>
          Registrar
        </button>
      </form>
    </Modal>
  );
}

function GoalRow({ goal, unallocated, onEdit, onContribute }: { goal: Goal; unallocated: string; onEdit: () => void; onContribute: () => void }) {
  const p = goal.progress;
  const toggle = useFinanceMutation((body: { paused?: boolean; completed?: boolean }) => updateGoal(goal.id, body));
  const done = Boolean(goal.completedAt);
  void unallocated;
  return (
    <li className={cn("bg-surface-sunken flex flex-col gap-3 rounded-[20px] p-4", (goal.pausedAt || done) && "opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-14 flex items-center gap-2 font-medium">
            {goal.name}
            {goal.priority === 1 && <Badge tone="warn">prioridade alta</Badge>}
            {goal.pausedAt && <Badge>pausada</Badge>}
            {done && <Badge tone="up">concluída</Badge>}
          </h3>
          <p className="text-12 text-text-muted">
            {goal.targetDate ? `Prazo ${brDate(goal.targetDate)}` : "Sem prazo"}
            {p.estimatedDate && p.remaining && /[1-9]/.test(p.remaining) ? ` · no ritmo atual, ${brDate(p.estimatedDate)}` : ""}
          </p>
        </div>
        <div className="flex gap-1">
          <button type="button" className={GHOST} onClick={() => toggle.mutate({ paused: !goal.pausedAt })} aria-label={goal.pausedAt ? "Retomar" : "Pausar"}>
            {goal.pausedAt ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
          </button>
          <button type="button" className={GHOST} onClick={onEdit}>
            Editar
          </button>
        </div>
      </div>
      <div>
        <div className="text-13 mb-1.5 flex justify-between gap-2">
          <span>
            <Money value={p.saved} className="font-medium" /> {p.target && <span className="text-text-muted">de <Money value={p.target} /></span>}
          </span>
          <span className="tabular-nums" data-sensitive>
            {p.percent !== null ? `${Math.round(p.percent)}%` : "—"}
          </span>
        </div>
        <Bar percent={p.percent ?? 0} />
      </div>
      <div className="text-12 text-text-muted flex flex-wrap gap-x-4 gap-y-1">
        {p.remaining && /[1-9]/.test(p.remaining) && (
          <span>
            Falta <Money value={p.remaining} className="text-text" />
          </span>
        )}
        {p.requiredMonthly && (
          <span>
            Precisa de <Money value={p.requiredMonthly} className="text-text" />
            /mês para o prazo
          </span>
        )}
        {/[1-9]/.test(p.pace) && (
          <span>
            Ritmo <Money value={p.pace} />
            /mês
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" className={SECONDARY} onClick={onContribute} disabled={done}>
          Aportar ou retirar
        </button>
        {!done && p.remaining === "0.00" && (
          <button type="button" className={GHOST} onClick={() => toggle.mutate({ completed: true })}>
            Marcar como concluída
          </button>
        )}
      </div>
    </li>
  );
}

export function GoalsSection() {
  const query = useGoals();
  const [modal, setModal] = useState<{ kind: "goal"; initial?: Goal; emergency?: boolean } | { kind: "contribute"; goal: Goal } | null>(null);
  const reserve = query.data?.items.find((g) => g.kind === "emergency");
  const goals = query.data?.items.filter((g) => g.kind === "goal") ?? [];

  return (
    <>
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} aria-hidden />
          <h2 className="text-16 font-medium">Reserva de emergência</h2>
        </div>
        {query.isPending ? (
          <Skeleton className="h-40 rounded-[20px]" />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : !reserve ? (
          <EmptyState
            icon={ShieldCheck}
            title="Sem reserva definida"
            description="Defina quantos meses de despesas essenciais quer guardar. O alvo acompanha o seu custo de vida real."
            action={
              <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "goal", emergency: true })}>
                Definir reserva
              </button>
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-12 text-text-muted">Acumulado</p>
                <p className="text-18 font-semibold">
                  <Money value={reserve.progress.saved} />
                </p>
              </div>
              <div>
                <p className="text-12 text-text-muted">Meses cobertos</p>
                <p className="text-18 font-semibold tabular-nums" data-sensitive>
                  {reserve.coveredMonths !== null ? reserve.coveredMonths.toLocaleString("pt-BR") : "—"} <span className="text-13 text-text-muted font-normal">de {reserve.months}</span>
                </p>
              </div>
              <div>
                <p className="text-12 text-text-muted">Custo essencial médio</p>
                <p className="text-18 font-semibold">
                  <Money value={query.data.essentialAverage} />
                </p>
              </div>
              <div>
                <p className="text-12 text-text-muted">Falta</p>
                <p className="text-18 font-semibold">{reserve.progress.remaining ? <Money value={reserve.progress.remaining} /> : "—"}</p>
              </div>
            </div>
            {reserve.progress.target === "0.00" || reserve.progress.target === null ? (
              <p className="text-13 text-text-muted">
                Ainda não há despesas essenciais nos últimos meses para calcular o alvo. Marque as categorias essenciais em Contas e registre os gastos do mês.
              </p>
            ) : (
              <Bar percent={reserve.progress.percent ?? 0} />
            )}
            <div className="flex gap-2">
              <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "contribute", goal: reserve })}>
                Aportar ou retirar
              </button>
              <button type="button" className={GHOST} onClick={() => setModal({ kind: "goal", initial: reserve })}>
                Ajustar
              </button>
            </div>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Target size={18} aria-hidden />
            <h2 className="text-16 font-medium">Metas</h2>
          </div>
          <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "goal" })}>
            <Plus size={14} aria-hidden />
            Nova meta
          </button>
        </div>
        {query.data && (
          <p className="text-12 text-text-muted">
            Destinado às metas <Money value={query.data.allocated} /> · livre nas contas <Money value={query.data.unallocated} tone />
          </p>
        )}
        {query.isPending ? (
          <Skeleton className="h-40 rounded-[20px]" />
        ) : goals.length === 0 ? (
          <EmptyState icon={Target} title="Nenhuma meta" description="Viagem, troca de carro, entrada de um imóvel: valor, prazo e quanto guardar por mês." />
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {goals.map((goal) => (
              <GoalRow
                key={goal.id}
                goal={goal}
                unallocated={query.data!.unallocated}
                onEdit={() => setModal({ kind: "goal", initial: goal })}
                onContribute={() => setModal({ kind: "contribute", goal })}
              />
            ))}
          </ul>
        )}
      </Card>

      {modal?.kind === "goal" && <GoalModal initial={modal.initial} emergency={modal.emergency} onClose={() => setModal(null)} />}
      {modal?.kind === "contribute" && query.data && <ContributionModal goal={modal.goal} unallocated={query.data.unallocated} onClose={() => setModal(null)} />}
    </>
  );
}

// -------------------------------------------------------------------- dívidas

function DebtModal({ onClose, initial }: { onClose: () => void; initial?: Debt }) {
  const accounts = useAccounts();
  const [creditor, setCreditor] = useState(initial?.creditor ?? "");
  const [kind, setKind] = useState<DebtKind>(initial?.kind ?? "personal");
  const [balance, setBalance] = useState(toField(initial?.balance));
  const [balanceDate, setBalanceDate] = useState(initial?.balanceDate ?? today());
  const [rate, setRate] = useState(initial?.monthlyRate ? initial.monthlyRate.replace(/\.?0+$/, "").replace(".", ",") : "");
  const [cet, setCet] = useState(initial?.cet ? initial.cet.replace(/\.?0+$/, "").replace(".", ",") : "");
  const [installment, setInstallment] = useState(toField(initial?.installment));
  const [total, setTotal] = useState(String(initial?.installmentsTotal ?? 12));
  const [paid, setPaid] = useState(String(initial?.installmentsPaid ?? 0));
  const [dueDay, setDueDay] = useState(String(initial?.dueDay ?? 10));
  const [accountId, setAccountId] = useState(initial?.accountId ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation((body: NewDebt) => (initial ? updateDebt(initial.id, body) : createDebt(body)));
  const remove = useFinanceMutation(() => deleteDebt(initial!.id));
  const pct = (text: string) => (text.trim() ? text.trim().replace(",", ".") : null);

  return (
    <Modal title={initial ? `Editar ${initial.creditor}` : "Nova dívida"} onClose={onClose} width={600}>
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const b = fromField(balance);
          const i = fromField(installment);
          if (!b || !i) return setError("Informe o saldo devedor e a parcela.");
          const r = pct(rate);
          const c = pct(cet);
          if ((r && !/^\d{1,4}(\.\d{1,4})?$/.test(r)) || (c && !/^\d{1,4}(\.\d{1,4})?$/.test(c))) return setError("Taxa inválida: use até quatro casas decimais.");
          save.mutate(
            {
              creditor: creditor.trim(),
              kind,
              balance: b,
              balanceDate,
              monthlyRate: r,
              cet: c,
              installment: i,
              installmentsTotal: Number(total),
              installmentsPaid: Number(paid),
              dueDay: Number(dueDay),
              accountId: accountId || null,
            },
            { onSuccess: onClose },
          );
        }}
      >
        <TextInput label="Credor" value={creditor} onChange={(e) => setCreditor(e.target.value)} required maxLength={80} autoFocus />
        <Select label="Modalidade" value={kind} onChange={(v) => setKind(v as DebtKind)}>
          {(Object.keys(DEBT_KIND_LABEL) as DebtKind[]).map((k) => (
            <option key={k} value={k}>
              {DEBT_KIND_LABEL[k]}
            </option>
          ))}
        </Select>
        <MoneyInput label="Saldo devedor" value={balance} onChange={setBalance} />
        <TextInput label="Data do saldo" type="date" value={balanceDate} onChange={(e) => setBalanceDate(e.target.value)} />
        <TextInput label="Juros ao mês (%)" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="1,99" hint="Sem a taxa, as simulações são estimativas." />
        <TextInput label="CET ao ano (%)" inputMode="decimal" value={cet} onChange={(e) => setCet(e.target.value)} placeholder="opcional" />
        <MoneyInput label="Parcela" value={installment} onChange={setInstallment} />
        <Select label="Dia do vencimento" value={dueDay} onChange={setDueDay}>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <TextInput label="Total de parcelas" type="number" min={1} max={600} value={total} onChange={(e) => setTotal(e.target.value)} />
        <TextInput label="Parcelas pagas" type="number" min={0} max={600} value={paid} onChange={(e) => setPaid(e.target.value)} />
        <Select label="Conta que paga" value={accountId} onChange={setAccountId} className="sm:col-span-2">
          <option value="">Nenhuma</option>
          {(accounts.data ?? [])
            .filter((a) => !a.archivedAt)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </Select>
        <div className="sm:col-span-2">
          <FormError error={error ?? save.error ?? remove.error} />
        </div>
        <div className="flex items-center justify-between sm:col-span-2">
          {initial ? (
            <button type="button" className={DANGER} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>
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

function PayDebtModal({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const accounts = useAccounts();
  const [amount, setAmount] = useState(toField(debt.installment));
  const [principal, setPrincipal] = useState("");
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState(debt.accountId ?? accounts.data?.[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const pay = useFinanceMutation(createTransaction);
  return (
    <Modal title={`Pagar parcela · ${debt.creditor}`} onClose={onClose} width={480}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          const p = principal ? fromField(principal) : null;
          if (!value) return setError("Informe o valor pago.");
          if (!accountId) return setError("Escolha a conta.");
          pay.mutate(
            {
              kind: "debt_payment",
              description: `Parcela ${debt.installmentsPaid + 1}/${debt.installmentsTotal} · ${debt.creditor}`,
              amount: value,
              principal: p,
              debtId: debt.id,
              accountId,
              date,
              status: "paid",
            },
            { onSuccess: onClose },
          );
        }}
      >
        <MoneyInput label="Valor pago" value={amount} onChange={setAmount} autoFocus />
        <MoneyInput
          label="Amortização (principal)"
          value={principal}
          onChange={setPrincipal}
          hint="Do boleto ou do extrato do contrato. O saldo devedor cai só por ela; o resto é juro, seguro e tarifa, e conta como despesa."
        />
        <Select label="Conta" value={accountId} onChange={setAccountId}>
          {(accounts.data ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <FormError error={error ?? pay.error} />
        <button type="submit" className={cn(PRIMARY, "self-end")} disabled={pay.isPending}>
          Registrar pagamento
        </button>
      </form>
    </Modal>
  );
}

function SimulateModal({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const [extra, setExtra] = useState("");
  const value = fromField(extra) ?? "0";
  const sim = useDebtSimulation(debt.id, value);
  const s = sim.data;
  return (
    <Modal title={`Amortização antecipada · ${debt.creditor}`} onClose={onClose} width={620}>
      <div className="flex flex-col gap-4">
        <MoneyInput label="Valor extra hoje" value={extra} onChange={setExtra} autoFocus />
        {s && (
          <>
            {s.estimated && <p className="text-13 text-warn">Sem a taxa do contrato, os números abaixo são estimativas sem juros.</p>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { title: "Hoje", months: s.current.months, interest: s.current.totalInterest, installment: debt.installment },
                { title: "Reduzindo o prazo", months: s.reduceTerm.months, interest: s.reduceTerm.totalInterest, installment: debt.installment },
                { title: "Reduzindo a parcela", months: s.reduceInstallment.result.months, interest: s.reduceInstallment.result.totalInterest, installment: s.reduceInstallment.installment },
              ].map((col) => (
                <div key={col.title} className="bg-surface-sunken rounded-[18px] p-4">
                  <p className="text-13 font-medium">{col.title}</p>
                  <p className="text-12 text-text-muted mt-2">Parcelas restantes</p>
                  <p className="text-16 font-semibold tabular-nums">{col.months}</p>
                  <p className="text-12 text-text-muted mt-1">Parcela</p>
                  <p className="text-14">
                    <Money value={col.installment} />
                  </p>
                  <p className="text-12 text-text-muted mt-1">Juros até o fim</p>
                  <p className="text-14">
                    <Money value={col.interest} />
                  </p>
                </div>
              ))}
            </div>
            {/[1-9]/.test(value) && (
              <p className="text-13 text-text-muted">
                Economia de juros reduzindo o prazo: <Money value={decimalOf(centsOf(s.current.totalInterest) - centsOf(s.reduceTerm.totalInterest))} className="text-up" />.
                Resultado estimado pela tabela Price; o banco pode cobrar diferente.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

export function DebtsSection() {
  const query = useDebts();
  const [modal, setModal] = useState<{ kind: "edit"; debt?: Debt } | { kind: "pay"; debt: Debt } | { kind: "sim"; debt: Debt } | null>(null);
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Landmark size={18} aria-hidden />
          <h2 className="text-16 font-medium">Dívidas e financiamentos</h2>
        </div>
        <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "edit" })}>
          <Plus size={14} aria-hidden />
          Nova dívida
        </button>
      </div>
      {query.data && query.data.items.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <div>
            <p className="text-12 text-text-muted">Saldo devedor</p>
            <p className="text-18 font-semibold">
              <Money value={query.data.total} />
            </p>
          </div>
          <div>
            <p className="text-12 text-text-muted">Parcelas por mês</p>
            <p className="text-18 font-semibold">
              <Money value={query.data.monthly} />
            </p>
          </div>
          <div>
            <p className="text-12 text-text-muted">Da renda do mês</p>
            <p className="text-18 font-semibold tabular-nums" data-sensitive>
              {query.data.incomeShare !== null ? `${query.data.incomeShare.toLocaleString("pt-BR")}%` : "—"}
            </p>
            {query.data.incomeShare === null && <p className="text-12 text-text-muted">sem receita registrada</p>}
          </div>
        </div>
      )}
      {query.isPending ? (
        <Skeleton className="h-40 rounded-[20px]" />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={Landmark} title="Nenhuma dívida" description="Empréstimos e financiamentos entram na previsão de caixa e no comprometimento da renda." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {query.data.items.map((debt) => (
            <li key={debt.id} className={cn("bg-surface-sunken flex flex-col gap-3 rounded-[20px] p-4", debt.closedAt && "opacity-60")}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-14 flex items-center gap-2 font-medium">
                    {debt.creditor}
                    {debt.overdue > 0 && <Badge tone="down">{debt.overdue} em atraso</Badge>}
                    {debt.closedAt && <Badge tone="up">quitada</Badge>}
                  </h3>
                  <p className="text-12 text-text-muted">
                    {DEBT_KIND_LABEL[debt.kind]}
                    {debt.monthlyRate ? ` · ${debt.monthlyRate.replace(/\.?0+$/, "").replace(".", ",")}% a.m.` : " · taxa não informada"}
                    {debt.cet ? ` · CET ${debt.cet.replace(/\.?0+$/, "").replace(".", ",")}% a.a.` : ""}
                  </p>
                </div>
                <button type="button" className={GHOST} onClick={() => setModal({ kind: "edit", debt })}>
                  Editar
                </button>
              </div>
              <div>
                <div className="text-13 mb-1.5 flex justify-between">
                  <span>
                    <Money value={debt.balance} className="font-medium" /> <span className="text-text-muted">em {brDate(debt.balanceDate)}</span>
                  </span>
                  <span className="text-text-muted tabular-nums">
                    {debt.installmentsPaid}/{debt.installmentsTotal}
                  </span>
                </div>
                <Bar percent={percentOf(String(debt.installmentsPaid), String(debt.installmentsTotal))} />
              </div>
              <p className="text-12 text-text-muted">
                Parcela <Money value={debt.installment} className="text-text" /> todo dia {debt.dueDay} · {debt.remaining} restantes
                {debt.plan.payable && debt.monthlyRate && (
                  <>
                    {" "}
                    · juros até o fim ≈ <Money value={debt.plan.totalInterest} />
                  </>
                )}
              </p>
              <div className="flex gap-2">
                <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "pay", debt })} disabled={Boolean(debt.closedAt)}>
                  Pagar parcela
                </button>
                <button type="button" className={GHOST} onClick={() => setModal({ kind: "sim", debt })}>
                  Simular amortização
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {modal?.kind === "edit" && <DebtModal initial={modal.debt} onClose={() => setModal(null)} />}
      {modal?.kind === "pay" && <PayDebtModal debt={modal.debt} onClose={() => setModal(null)} />}
      {modal?.kind === "sim" && <SimulateModal debt={modal.debt} onClose={() => setModal(null)} />}
    </Card>
  );
}
