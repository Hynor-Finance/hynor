"use client";

import { ArrowRightLeft, CheckCircle2, Clock3, Link2, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Badge, FIELD, GHOST, PRIMARY, SECONDARY, fromField, today } from "@/components/finance/kit";
import { IssueItem } from "@/components/investimentos/conferencia";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useModules } from "@/hooks/modules";
import { useVinculo, useVinculoMutation } from "@/hooks/queries";
import { disableVinculo, enableVinculo, simulateAporte } from "@/lib/api/resources";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import type { VinculoGoal, VinculoSimulation, VinculoTransfer } from "@/types/domain";

const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

const STATUS: Record<VinculoTransfer["status"], { label: string; tone: "up" | "warn" | "down" | "muted"; Icon: typeof CheckCircle2 }> = {
  confirmed: { label: "Aporte confirmado", tone: "up", Icon: CheckCircle2 },
  "in-transit": { label: "Aguardando confirmação", tone: "muted", Icon: Clock3 },
  ambiguous: { label: "Escolha o crédito", tone: "warn", Icon: TriangleAlert },
  missing: { label: "Não chegou", tone: "down", Icon: TriangleAlert },
};

/**
 * O vínculo opcional entre Finanças e Investimentos (REV05 pp. 22–23). Só
 * aparece para quem tem os dois produtos. Desligado, explica o que faria;
 * ligado, mostra o aporte do mês com as duas pontas, a meta contra a margem e
 * uma simulação que não grava nada.
 */
export function VinculoCard({ className, showIssues = true }: { className?: string; /** Em Proventos a fila de Investimentos já lista as pendências. */ showIssues?: boolean }) {
  const modules = useModules();
  const both = Boolean(modules?.includes("financas") && modules.includes("investimentos"));
  const query = useVinculo(both);
  const enable = useVinculoMutation(() => enableVinculo());
  const disable = useVinculoMutation(() => disableVinculo());
  const [confirmOff, setConfirmOff] = useState(false);

  if (!both) return null;
  if (!query.data) {
    return (
      <Card className={className}>
        <Skeleton className="h-32 w-full" />
      </Card>
    );
  }
  const data = query.data;

  if (!data.enabled || !data.joint) {
    return (
      <Card className={cn("flex flex-col gap-3", className)}>
        <h2 className="text-16 flex items-center gap-2 font-medium">
          <Link2 className="size-4" aria-hidden /> Vínculo entre Finanças e Investimentos
        </h2>
        <p className="text-13 text-text-muted max-w-[640px]">
          Ligado, a Hynor junta as duas pontas de cada aporte: a saída do banco e o crédito na corretora viram um evento só, contado uma vez. A meta de aporte
          do mês passa a ser comparada com a sua margem antes de qualquer transferência. Você pode desligar quando quiser; os dois serviços seguem
          funcionando separados.
        </p>
        {data.disabledAt && <p className="text-13 text-text-muted">Desligado em {dm(data.disabledAt.slice(0, 10))}. Nada novo é cruzado.</p>}
        <span>
          <button type="button" className={PRIMARY} disabled={enable.isPending} onClick={() => enable.mutate(undefined)}>
            Ligar o vínculo
          </button>
        </span>
      </Card>
    );
  }

  const { month, goal, transfers, issues } = data.joint;
  return (
    <Card className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-16 flex items-center gap-2 font-medium">
          <ArrowRightLeft className="size-4" aria-hidden /> Aporte do mês
        </h2>
        <Badge tone="up">Vínculo ligado</Badge>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1" data-sensitive>
        <span className="text-26 font-medium tabular-nums">{formatCurrency(month.confirmed)}</span>
        <span className="text-13 text-text-muted tabular-nums">
          confirmados na corretora
          {/[1-9]/.test(month.inTransit) && ` · ${formatCurrency(month.inTransit)} aguardando confirmação`}
          {goal.status !== "no-goal" && ` · meta de ${formatCurrency(goal.goal)}`}
        </span>
      </div>

      <GoalLine goal={goal} />
      {(goal.status === "fits" || goal.status === "short") && <Simulator suggested={goal.remaining} />}

      {transfers.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {transfers.slice(0, 5).map((t) => {
            const status = STATUS[t.status];
            return (
              <li key={t.id} className="text-13 flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 truncate" data-sensitive>
                  <span className="text-text-muted tabular-nums">{dm(t.date)}</span> {t.accountName} → {t.deposit ? t.deposit.broker : "corretora"}
                  {t.deposit && <span className="text-text-muted tabular-nums"> (crédito em {dm(t.deposit.date)})</span>}
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums" data-sensitive>
                    {formatCurrency(t.amount)}
                  </span>
                  <Badge tone={status.tone}>
                    <status.Icon className="mr-1 size-3" aria-hidden />
                    {status.label}
                  </Badge>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {transfers.length === 0 && (
        <p className="text-13 text-text-muted">
          Nenhuma saída do banco para a corretora nos últimos 60 dias. Uma transferência aparece aqui quando o extrato do banco a mostra; o extrato da
          corretora confirma a outra ponta.
        </p>
      )}

      {showIssues && issues.length > 0 && (
        <ul className="flex flex-col gap-2">
          {issues.map((issue) => (
            <IssueItem key={issue.id} issue={issue} />
          ))}
        </ul>
      )}

      <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
        {!confirmOff ? (
          <button type="button" className={GHOST} onClick={() => setConfirmOff(true)}>
            Desligar o vínculo
          </button>
        ) : (
          <>
            <span className="text-13 text-text-muted max-w-[520px]">
              Os cálculos conjuntos param. Os aportes já confirmados continuam registrados como aporte no Finanças, e cada um pode ser desfeito em Vínculos.
            </span>
            <button type="button" className={SECONDARY} disabled={disable.isPending} onClick={() => disable.mutate(undefined)}>
              Desligar
            </button>
            <button type="button" className={GHOST} onClick={() => setConfirmOff(false)}>
              Cancelar
            </button>
          </>
        )}
      </div>
    </Card>
  );
}

function GoalLine({ goal }: { goal: VinculoGoal }) {
  if (goal.status === "no-goal") {
    return <p className="text-13 text-text-muted">Sem meta de aporte mensal. Defina uma em Metas do investidor para comparar com a sua margem.</p>;
  }
  if (goal.status === "met") {
    return <p className="text-14">Meta do mês atingida: {formatCurrency(goal.confirmed)} confirmados de {formatCurrency(goal.goal)}.</p>;
  }
  if (goal.status === "awaiting") {
    return (
      <p className="text-14" data-sensitive>
        <Clock3 className="mr-1 inline size-4 align-[-3px]" aria-hidden />
        {goal.sentence}
      </p>
    );
  }
  return (
    <p className={cn("text-14", goal.status === "short" && "text-warn")} data-sensitive>
      {goal.status === "short" && <TriangleAlert className="mr-1 inline size-4 align-[-3px]" aria-hidden />}
      {goal.sentence}
    </p>
  );
}

/** "E se eu aportar X em tal dia?": só a margem responde; não grava saldo nem meta. */
function Simulator({ suggested }: { suggested: string }) {
  const [amount, setAmount] = useState(suggested.replace(".", ","));
  const [date, setDate] = useState(today());
  const [result, setResult] = useState<VinculoSimulation | null>(null);
  const [busy, setBusy] = useState(false);
  const value = fromField(amount);
  const run = async () => {
    if (!value) return;
    setBusy(true);
    try {
      setResult(await simulateAporte({ amount: value, date }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="border-border flex flex-col gap-2 rounded-[16px] border px-4 py-3">
      <span className="text-13 text-text-muted">Simular outro valor ou outra data. Nada é gravado.</span>
      <div className="flex flex-wrap items-center gap-2">
        <input className={cn(FIELD, "w-36 tabular-nums")} inputMode="decimal" aria-label="Valor do aporte" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className={cn(FIELD, "w-44 tabular-nums")} type="date" aria-label="Data do aporte" value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className={SECONDARY} disabled={!value || busy} onClick={run}>
          Simular
        </button>
      </div>
      {result && (
        <span className="text-13 tabular-nums" data-sensitive>
          {result.below
            ? `Com ${formatCurrency(result.amount)} em ${dm(result.date)}, o menor saldo vai a ${formatCurrency(result.lowest.balance)} em ${dm(result.lowest.date)}: ${formatCurrency(result.below)} abaixo do mínimo de ${formatCurrency(result.floor)}.`
            : `Com ${formatCurrency(result.amount)} em ${dm(result.date)}, o menor saldo fica em ${formatCurrency(result.lowest.balance)} em ${dm(result.lowest.date)}, acima do mínimo de ${formatCurrency(result.floor)}.`}
        </span>
      )}
    </div>
  );
}
