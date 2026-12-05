"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { errorMessage } from "@/components/auth/form";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useGoalProgress, usePlan, useSaveGoals } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare, parseAmount } from "@/lib/format";
import type { GoalProgress, InvestorGoals as Goals } from "@/types/domain";

const LABEL = "text-13 text-text-muted mb-2 block";
const FIELD =
  "text-14 border-border bg-surface-sunken focus:border-focus h-11 w-full rounded-full border px-4 tabular-nums outline-none transition-colors";

/** `"1500.00"` → `"1.500,00"`, para o campo. Só exibição: o valor gravado segue string. */
const toField = (value: string | null | undefined) =>
  value ? new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value)) : "";

const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return new Intl.DateTimeFormat("en-CA").format(date);
};

const brDate = (date: string) => date.split("-").reverse().join("/");

/**
 * Metas do investidor: renda passiva, patrimônio até uma data e aporte mensal.
 *
 * Cada meta é opcional — campo vazio é "sem meta", não zero. O progresso vem
 * da API, calculado com o que o painel já tem: proventos, valor investido e
 * lançamentos. Nenhuma projeção com rentabilidade suposta: o aporte que falta
 * para a meta de patrimônio é o piso, sem contar rendimento, e diz isso.
 */
export function InvestorGoals({ className }: { className?: string }) {
  const plan = usePlan();
  const progress = useGoalProgress();
  // Aqui e não no formulário: ele remonta ao salvar, e o "Metas salvas" sumiria junto.
  const mutation = useSaveGoals();

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 font-medium">Metas do investidor</h2>
      <p className="text-13 text-text-muted mt-1 max-w-[62ch]">
        Quanto você quer receber, ter e aportar. Deixe em branco a meta que não quiser acompanhar.
      </p>

      {plan.isPending ? (
        <div className="mt-6 grid gap-4">
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      ) : plan.isError ? (
        <p role="alert" className="text-13 text-down mt-6">
          Não foi possível carregar as metas. {errorMessage(plan.error)}
        </p>
      ) : (
        // Remonta quando o que está gravado muda: o formulário nasce do valor salvo, sem efeito.
        <GoalsForm
          key={JSON.stringify(plan.data.goals)}
          saved={plan.data.goals}
          progress={progress.data}
          mutation={mutation}
        />
      )}
    </Card>
  );
}

function GoalsForm({
  saved,
  progress,
  mutation,
}: {
  saved: Goals;
  progress: GoalProgress | undefined;
  mutation: ReturnType<typeof useSaveGoals>;
}) {
  const [income, setIncome] = useState(toField(saved.passiveIncome));
  const [wealth, setWealth] = useState(toField(saved.wealth?.amount));
  const [wealthDate, setWealthDate] = useState(saved.wealth?.date ?? "");
  const [contribution, setContribution] = useState(toField(saved.monthlyContribution));

  const parsed = {
    income: income.trim() === "" ? null : parseAmount(income),
    wealth: wealth.trim() === "" ? null : parseAmount(wealth),
    contribution: contribution.trim() === "" ? null : parseAmount(contribution),
  };
  const invalid =
    (income.trim() !== "" && !parsed.income) ||
    (wealth.trim() !== "" && !parsed.wealth) ||
    (contribution.trim() !== "" && !parsed.contribution);
  // Patrimônio pede os dois: valor sem data não tem prazo, data sem valor não tem alvo.
  const wealthIncomplete = (wealth.trim() === "") !== (wealthDate === "");

  const next: Goals = {
    passiveIncome: parsed.income,
    wealth: parsed.wealth && wealthDate ? { amount: parsed.wealth, date: wealthDate } : null,
    monthlyContribution: parsed.contribution,
  };
  const changed = JSON.stringify(next) !== JSON.stringify(normalize(saved));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (invalid || wealthIncomplete || !changed) return;
    mutation.mutate(next);
  }

  const reset = () => mutation.reset();

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
      <Goal
        title="Renda passiva mensal"
        description="Comparada com a média de proventos creditados nos últimos 12 meses."
        field={
          <MoneyInput
            id="goal-income"
            label="Quero receber por mês"
            value={income}
            onChange={(text) => {
              setIncome(text);
              reset();
            }}
          />
        }
        status={<IncomeStatus goal={progress?.passiveIncome} />}
        progress={progress?.passiveIncome?.available ? progress.passiveIncome.progress : null}
      />

      <Goal
        title="Patrimônio investido"
        description="O valor da carteira hoje contra o que você quer ter até a data."
        field={
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyInput
              id="goal-wealth"
              label="Quero ter"
              value={wealth}
              onChange={(text) => {
                setWealth(text);
                reset();
              }}
            />
            <div>
              <label className={LABEL} htmlFor="goal-wealth-date">
                Até
              </label>
              <input
                id="goal-wealth-date"
                type="date"
                min={tomorrow()}
                value={wealthDate}
                onChange={(event) => {
                  setWealthDate(event.target.value);
                  reset();
                }}
                aria-invalid={wealthIncomplete || undefined}
                className={cn(FIELD, wealthIncomplete && "border-down")}
              />
            </div>
          </div>
        }
        status={
          wealthIncomplete ? (
            <span className="text-down">Informe o valor e a data.</span>
          ) : (
            <WealthStatus goal={progress?.wealth} />
          )
        }
        progress={progress?.wealth?.progress ?? null}
      />

      <Goal
        title="Aporte mensal"
        description="Compras e depósitos do mês, menos vendas e resgates."
        field={
          <MoneyInput
            id="goal-contribution"
            label="Quero aportar por mês"
            value={contribution}
            onChange={(text) => {
              setContribution(text);
              reset();
            }}
          />
        }
        status={<ContributionStatus goal={progress?.monthlyContribution} />}
        progress={progress?.monthlyContribution?.progress ?? null}
      />

      {(mutation.error || invalid) && (
        <p role="alert" className="text-13 text-down">
          {invalid ? "Algum valor não é um número válido." : errorMessage(mutation.error)}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        {mutation.isSuccess && !changed && (
          <span role="status" className="text-13 text-text-muted flex items-center gap-1.5">
            <Check size={14} strokeWidth={2} aria-hidden />
            Metas salvas
          </span>
        )}
        <button
          type="submit"
          disabled={!changed || invalid || wealthIncomplete || mutation.isPending}
          className="text-14 bg-text text-bg press flex h-11 items-center rounded-full px-5 font-medium hover:opacity-90 disabled:opacity-40"
        >
          {mutation.isPending ? "Salvando…" : "Salvar metas"}
        </button>
      </div>
    </form>
  );
}

/** O gravado no mesmo formato do que o formulário monta, para comparar. */
function normalize(goals: Goals): Goals {
  return {
    passiveIncome: goals.passiveIncome ? parseAmount(goals.passiveIncome.replace(".", ",")) : null,
    wealth: goals.wealth ? { amount: parseAmount(goals.wealth.amount.replace(".", ","))!, date: goals.wealth.date } : null,
    monthlyContribution: goals.monthlyContribution ? parseAmount(goals.monthlyContribution.replace(".", ",")) : null,
  };
}

// ------------------------------------------------------------------- pieces

function Goal({
  title,
  description,
  field,
  status,
  progress,
}: {
  title: string;
  description: string;
  field: React.ReactNode;
  status: React.ReactNode;
  progress: number | null;
}) {
  return (
    <section className="border-border bg-surface-sunken rounded-card border p-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr] lg:items-start">
        <div>
          <h3 className="text-14 font-medium">{title}</h3>
          <p className="text-12 text-text-muted mt-1">{description}</p>
        </div>
        {field}
      </div>
      <div className="mt-4">
        {progress !== null && <ProgressBar value={progress} label={title} />}
        <p className="text-13 text-text-muted mt-2 tabular-nums" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  const width = Math.min(100, Math.max(0, value));
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={`Progresso: ${label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(width)}
        className="bg-surface h-2 flex-1 overflow-hidden rounded-full"
      >
        <div
          className={cn("h-full rounded-full motion-safe:transition-[width]", value >= 100 ? "bg-up" : "bg-brand-teal")}
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="text-13 w-14 text-right font-medium tabular-nums">{formatShare(value)}</span>
    </div>
  );
}

function IncomeStatus({ goal }: { goal: GoalProgress["passiveIncome"] | undefined }) {
  if (!goal) return null;
  if (!goal.available) return "Sem cotações ligadas não há proventos para comparar.";
  return (
    <>
      Média de <span data-sensitive>{formatCurrency(goal.current)}</span> por mês, de{" "}
      <span data-sensitive>{formatCurrency(goal.target)}</span>.
    </>
  );
}

function WealthStatus({ goal }: { goal: GoalProgress["wealth"] | undefined }) {
  if (!goal) return null;
  if (goal.reached) {
    return (
      <>
        Meta atingida: <span data-sensitive>{formatCurrency(goal.current)}</span> investidos.
      </>
    );
  }
  return (
    <>
      Faltam <span data-sensitive>{formatCurrency(goal.missing)}</span> até {brDate(goal.date)}
      {goal.neededPerMonth && (
        <>
          {" "}
          — <span data-sensitive>{formatCurrency(goal.neededPerMonth)}</span> por mês em {goal.monthsLeft}{" "}
          {goal.monthsLeft === 1 ? "mês" : "meses"}, sem contar rendimento
        </>
      )}
      .
    </>
  );
}

function ContributionStatus({ goal }: { goal: GoalProgress["monthlyContribution"] | undefined }) {
  if (!goal) return null;
  return (
    <>
      Neste mês: <span data-sensitive>{formatCurrency(goal.thisMonth)}</span>. Média de{" "}
      <span data-sensitive>{formatCurrency(goal.average)}</span> nos últimos 12 meses; a meta foi batida em{" "}
      {goal.monthsMet} {goal.monthsMet === 1 ? "mês" : "meses"}.
    </>
  );
}

function MoneyInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className={LABEL} htmlFor={id}>
        {label}
      </label>
      <div className="border-border bg-surface focus-within:border-focus flex h-11 items-center overflow-hidden rounded-full border transition-colors">
        <span className="text-13 text-text-muted border-border bg-surface-sunken grid h-full place-items-center border-r px-3.5">
          R$
        </span>
        <input
          id={id}
          inputMode="decimal"
          value={value}
          placeholder="Sem meta"
          onChange={(event) => onChange(event.target.value)}
          className="text-14 h-full w-full bg-transparent px-4 tabular-nums outline-none"
        />
      </div>
    </div>
  );
}
