"use client";

import { FlaskConical, Plus, TrendingUp, X } from "lucide-react";
import { useState } from "react";

import { BalanceChart } from "@/components/finance/charts";
import { CapacityTable } from "@/components/finance/home";
import { Badge, Check, FormError, Money, MoneyInput, PRIMARY, SECONDARY, Select, TextInput, brDate, fromField, shortDate, today } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { useCashflow, useSimulation } from "@/hooks/finance-queries";
import type { Cashflow, Horizon, SimulationAdjustment } from "@/types/finance";

const HORIZONS: { value: Horizon; label: string }[] = [
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "12m", label: "12 meses" },
];

const KIND_TEXT = { pending: "lançado", invoice: "fatura", recurrence: "recorrência", debt: "parcela" } as const;

function Summary({ data }: { data: Cashflow }) {
  const p = data.projection;
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div>
        <p className="text-12 text-text-muted">Saldo hoje</p>
        <p className="text-18 font-semibold">
          <Money value={p.start} tone />
        </p>
      </div>
      <div>
        <p className="text-12 text-text-muted">Fim do período ({brDate(data.horizon)})</p>
        <p className="text-18 font-semibold">
          <Money value={p.end} tone />
        </p>
      </div>
      <div>
        <p className="text-12 text-text-muted">Menor saldo previsto</p>
        <p className="text-18 font-semibold">
          <Money value={p.lowest.balance} tone />
        </p>
        <p className="text-12 text-text-muted">em {brDate(p.lowest.date)}</p>
      </div>
      <div>
        <p className="text-12 text-text-muted">Risco de faltar dinheiro</p>
        <p className={p.shortfall ? "text-18 text-down font-semibold" : "text-18 font-semibold"}>{p.shortfall ? `a partir de ${brDate(p.shortfall)}` : "Nenhum no período"}</p>
      </div>
    </div>
  );
}

export function CashflowView() {
  const [horizon, setHorizon] = useState<Horizon>("3m");
  const [income, setIncome] = useState(true);
  const query = useCashflow(horizon, income);
  const simulation = useSimulation();
  const [adjustments, setAdjustments] = useState<SimulationAdjustment[]>([]);
  const [simOpen, setSimOpen] = useState(false);

  // Simulação ativa substitui a consulta normal; nada é gravado.
  const data = adjustments.length > 0 && simulation.data ? simulation.data : query.data;

  function run(next: SimulationAdjustment[]) {
    setAdjustments(next);
    if (next.length > 0) simulation.mutate({ horizon, includeIncome: income, adjustments: next });
    else simulation.reset();
  }

  return (
    <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
      <Card className="flex flex-col gap-5 lg:col-span-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-16 font-medium">Saldo previsto</h2>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Horizonte"
              options={HORIZONS}
              value={horizon}
              onChange={(h) => {
                setHorizon(h);
                if (adjustments.length) simulation.mutate({ horizon: h, includeIncome: income, adjustments });
              }}
            />
            <SegmentedControl
              label="Receitas futuras"
              options={[
                { value: "with", label: "Com receitas" },
                { value: "without", label: "Sem novas entradas" },
              ]}
              value={income ? "with" : "without"}
              onChange={(v) => {
                setIncome(v === "with");
                if (adjustments.length) simulation.mutate({ horizon, includeIncome: v === "with", adjustments });
              }}
            />
          </div>
        </div>
        {query.isPending ? (
          <Skeleton className="h-[320px] rounded-[20px]" />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : data ? (
          <>
            <Summary data={data} />
            {adjustments.length > 0 && (
              <p className="text-13 text-warn flex items-center gap-2">
                <FlaskConical size={14} aria-hidden /> Simulação: nada foi gravado. A linha tracejada é a previsão sem as alterações.
              </p>
            )}
            <BalanceChart points={data.projection.points} baseline={data.baseline} protectedMinimum={data.capacity.protectedMinimum} title="Saldo previsto por dia" height={320} />
            {data.accounts.length > 0 && (
              <div className="text-13 text-warn">
                {data.accounts.map((a) => (
                  <p key={a.accountId}>
                    O total cobre, mas {a.name} fica negativa em {brDate(a.date)} (<Money value={a.balance} tone={false} />): transfira antes.
                  </p>
                ))}
              </div>
            )}
          </>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-4 lg:col-span-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-16 font-medium">Livre para investir</h2>
          <Badge>{income ? "com receitas" : "sem novas entradas"}</Badge>
        </div>
        {data ? (
          <>
            <p className="text-34 font-semibold">
              <Money value={data.capacity.capacity} />
            </p>
            {data.capacity.deficit && (
              <p className="text-13 text-down">
                Déficit de <Money value={data.capacity.deficit.amount} tone={false} /> em {brDate(data.capacity.deficit.date)}: não há capacidade de aporte.
              </p>
            )}
            <CapacityTable data={data.capacity} />
            <p className="text-12 text-text-muted">
              É o menor saldo de todos os dias até {brDate(data.capacity.horizon)}, descontado o mínimo protegido — não o saldo do fim. Um gasto novo ou
              um aporte reduz este valor na mesma medida.
            </p>
          </>
        ) : (
          <Skeleton className="h-56 rounded-[20px]" />
        )}
      </Card>

      <Card className="flex flex-col gap-4 lg:col-span-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-16 font-medium">Movimentos previstos</h2>
          <button type="button" className={SECONDARY} onClick={() => setSimOpen(!simOpen)}>
            <FlaskConical size={14} aria-hidden />
            Simular
          </button>
        </div>
        {simOpen && <SimulationForm adjustments={adjustments} onChange={run} error={simulation.error} />}
        {!data ? (
          <Skeleton className="h-56 rounded-[20px]" />
        ) : data.events.length === 0 ? (
          <EmptyState icon={TrendingUp} title="Nada previsto" description="Cadastre contas pendentes, recorrências e cartões para a previsão ganhar forma." />
        ) : (
          <ul className="flex max-h-[520px] flex-col overflow-y-auto">
            {data.events.map((event, i) => (
              <li key={`${event.refId}-${event.date}-${i}`} className="border-border flex items-center gap-3 border-t py-2 first:border-t-0">
                <span className="text-13 w-12 shrink-0 tabular-nums">{shortDate(event.date)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-14 truncate">{event.label}</p>
                  <p className="text-12 text-text-muted flex flex-wrap gap-2">
                    <span>{KIND_TEXT[event.kind]}</span>
                    {!event.confirmed && <Badge>{event.refId.startsWith("sim:") ? "simulado" : "estimado"}</Badge>}
                    {event.overdue && <span className="text-down">atrasado desde {shortDate(event.originalDate)}</span>}
                    {event.accountName && <span>· {event.accountName}</span>}
                  </p>
                </div>
                <Money value={event.cents} signed="auto" className="text-14" />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function SimulationForm({ adjustments, onChange, error }: { adjustments: SimulationAdjustment[]; onChange: (next: SimulationAdjustment[]) => void; error: unknown }) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [type, setType] = useState<"expense" | "income" | "delay">("expense");
  const [delay, setDelay] = useState("15");
  const [installments, setInstallments] = useState(false);
  const [count, setCount] = useState("3");
  const [local, setLocal] = useState<string | null>(null);

  function add(event: React.FormEvent) {
    event.preventDefault();
    if (type === "delay") {
      onChange([...adjustments.filter((a) => !a.delayIncomeDays), { date, amount: "0", negative: false, label: `Receitas atrasam ${delay} dias`, delayIncomeDays: Number(delay) }]);
      return;
    }
    const value = fromField(amount);
    if (!value || !/[1-9]/.test(value)) return setLocal("Informe o valor.");
    setLocal(null);
    const n = installments ? Math.max(1, Number(count) || 1) : 1;
    const next = Array.from({ length: n }, (_, i) => {
      const [y, m, d] = date.split("-").map(Number) as [number, number, number];
      const index = y * 12 + m - 1 + i;
      const day = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}`;
      return { date: i === 0 ? date : day, amount: value, negative: type === "expense", label: `${label || (type === "expense" ? "Despesa extra" : "Receita extra")}${n > 1 ? ` ${i + 1}/${n}` : ""}` };
    });
    onChange([...adjustments, ...next]);
    setAmount("");
    setLabel("");
  }

  return (
    <div className="bg-surface-sunken flex flex-col gap-3 rounded-[18px] p-4">
      <form onSubmit={add} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="Simular" value={type} onChange={(v) => setType(v as typeof type)}>
          <option value="expense">Despesa extraordinária ou parcela nova</option>
          <option value="income">Receita ou aporte recebido</option>
          <option value="delay">Atraso das receitas recorrentes</option>
        </Select>
        {type === "delay" ? (
          <TextInput label="Dias de atraso" type="number" min={1} max={120} value={delay} onChange={(e) => setDelay(e.target.value)} />
        ) : (
          <>
            <TextInput label="Descrição" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Conserto do carro" />
            <MoneyInput label="Valor" value={amount} onChange={setAmount} />
            <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            {type === "expense" && (
              <div className="flex items-end gap-3 sm:col-span-2">
                <Check label="Repetir por mês (parcelas)" checked={installments} onChange={setInstallments} />
                {installments && <TextInput label="Vezes" type="number" min={2} max={24} value={count} onChange={(e) => setCount(e.target.value)} className="w-24" />}
              </div>
            )}
          </>
        )}
        <div className="flex items-end sm:col-span-2">
          <button type="submit" className={PRIMARY}>
            <Plus size={16} aria-hidden />
            Adicionar à simulação
          </button>
        </div>
      </form>
      <FormError error={local ?? error} />
      {adjustments.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {adjustments.map((adj, i) => (
            <li key={`${adj.label}-${i}`} className="text-12 border-border bg-surface flex items-center gap-2 rounded-full border py-1 ps-3 pe-1">
              {adj.label} {!adj.delayIncomeDays && <Money value={adj.amount} signed={adj.negative ? "out" : "in"} />}
              <button type="button" aria-label={`Remover ${adj.label}`} onClick={() => onChange(adjustments.filter((_, j) => j !== i))} className="text-text-muted hover:text-text grid size-6 place-items-center rounded-full">
                <X size={12} aria-hidden />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="text-12 text-text-muted hover:text-text py-1" onClick={() => onChange([])}>
              Limpar simulação
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
