"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { monthShort, shortDate } from "@/components/finance/kit";
import { formatCurrency } from "@/lib/format";
import type { ProjectionPoint } from "@/types/finance";

/**
 * Gráficos só desenham: os números vêm prontos da API, em decimal. `Number()`
 * aqui é posição de pixel, nunca conta de dinheiro (regra 9).
 */

function Tip({ active, payload, label, labeler }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string; labeler: (label: string) => string }) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="bg-surface-dock border-border shadow-tooltip text-13 rounded-[14px] border px-3 py-2">
      <p className="text-text-muted mb-1">{labeler(label)}</p>
      {payload.map((item) => (
        <p key={item.name} className="flex items-center gap-2 tabular-nums" data-sensitive>
          <span aria-hidden className="inline-block size-2 rounded-full" style={{ background: item.color }} />
          <span className="text-text-muted">{item.name}</span>
          <span className="font-medium">{formatCurrency(item.value ?? 0)}</span>
        </p>
      ))}
    </div>
  );
}

const axisTick = { fontSize: 11, fill: "var(--color-text-faint)" };

/** `R$ 12,4 mil` no eixo: o eixo é redundante com a dica, o valor exato fica nela. */
function compact(value: number): string {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function BalanceChart({
  points,
  baseline,
  protectedMinimum,
  height = 220,
  title,
}: {
  points: ProjectionPoint[];
  baseline?: ProjectionPoint[] | null;
  protectedMinimum?: string;
  height?: number;
  title: string;
}) {
  const data = points.map((point, index) => ({
    date: point.date,
    saldo: Number(point.balance),
    ...(baseline ? { semSimulacao: Number(baseline[index]?.balance ?? point.balance) } : {}),
  }));
  const negative = data.some((d) => d.saldo < 0);
  const step = Math.max(1, Math.ceil(data.length / 6));
  const ticks = data.filter((_, i) => i % step === 0).map((d) => d.date);

  return (
    <div data-sensitive style={{ height }} className="-mx-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false} title={title}>
          <defs>
            <linearGradient id="balance-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-up)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-up)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="date" ticks={ticks} tickFormatter={shortDate} tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={compact} tick={axisTick} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={<Tip labeler={shortDate} />} cursor={{ stroke: "var(--color-focus)" }} />
          {negative && <ReferenceLine y={0} stroke="var(--color-down)" strokeDasharray="4 4" />}
          {protectedMinimum && Number(protectedMinimum) > 0 && (
            <ReferenceLine
              y={Number(protectedMinimum)}
              stroke="var(--color-warn)"
              strokeDasharray="4 4"
              label={{ value: "mínimo protegido", position: "insideTopLeft", fontSize: 11, fill: "var(--color-text-muted)" }}
            />
          )}
          <Area type="stepAfter" dataKey="saldo" name="Saldo previsto" stroke="var(--color-up)" strokeWidth={2} fill="url(#balance-fill)" isAnimationActive={false} />
          {baseline && <Line type="stepAfter" dataKey="semSimulacao" name="Sem a simulação" stroke="var(--color-text-faint)" strokeDasharray="4 4" dot={false} isAnimationActive={false} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyBars({
  series,
  height = 240,
  title,
}: {
  series: { month: string; income: string; expense: string }[];
  height?: number;
  title: string;
}) {
  const data = series.map((item) => ({ month: item.month, receitas: Number(item.income), despesas: Number(item.expense) }));
  return (
    <div data-sensitive style={{ height }} className="-mx-2">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false} title={title} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="month" tickFormatter={monthShort} tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={compact} tick={axisTick} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={<Tip labeler={(m) => `${monthShort(m)}/${m.slice(2, 4)}`} />} cursor={{ fill: "var(--color-surface-sunken)" }} />
          <Bar dataKey="receitas" name="Receitas" fill="var(--color-up)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="despesas" name="Despesas" fill="var(--color-series-7)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Fluxo mês a mês: barras de entrada e saída lado a lado e a linha do que
 * sobrou (receitas − despesas). Abaixo de zero, a linha de referência marca o
 * mês que fechou no vermelho.
 */
export function FlowHistoryChart({
  series,
  height = 260,
  title,
}: {
  series: { month: string; income: string; expense: string; result: string }[];
  height?: number;
  title: string;
}) {
  const data = series.map((item) => ({ month: item.month, receitas: Number(item.income), despesas: Number(item.expense), sobra: Number(item.result) }));
  const negative = data.some((d) => d.sobra < 0);
  return (
    <div data-sensitive style={{ height }} className="-mx-2">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false} title={title} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="month" tickFormatter={monthShort} tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={compact} tick={axisTick} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={<Tip labeler={(m) => `${monthShort(m)}/${m.slice(2, 4)}`} />} cursor={{ fill: "var(--color-surface-sunken)" }} />
          {negative && <ReferenceLine y={0} stroke="var(--color-down)" strokeDasharray="4 4" />}
          <Bar dataKey="receitas" name="Entrou" fill="var(--color-up)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="despesas" name="Saiu" fill="var(--color-series-7)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Line type="monotone" dataKey="sobra" name="Sobrou" stroke="var(--color-text)" strokeWidth={2} dot={{ r: 3, fill: "var(--color-surface)", strokeWidth: 2 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
