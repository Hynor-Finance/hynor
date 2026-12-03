"use client";

import { CloudOff, LineChart as LineChartIcon } from "lucide-react";
import { useState } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { Variation } from "@/components/ui/Variation";
import { useBenchmarks } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatAxisDate, formatShare, formatSignedPercent } from "@/lib/format";
import type { BenchmarkPeriod, BenchmarkPoint } from "@/types/domain";

const PERIODS = [
  { value: "mtd", label: "Mês" },
  { value: "ytd", label: "Ano" },
  { value: "12m", label: "12M" },
  { value: "all", label: "Tudo" },
] as const satisfies readonly { value: BenchmarkPeriod; label: string }[];

const PERIOD_SPOKEN: Record<BenchmarkPeriod, string> = {
  mtd: "no mês",
  ytd: "no ano",
  "12m": "em doze meses",
  all: "desde o primeiro lançamento",
};

/**
 * As três linhas. Cada uma tem cor **e** traço próprios — contínuo, tracejado,
 * pontilhado — e a legenda desenha o traço, não só a cor (regra 5).
 */
const SERIES = [
  { key: "portfolio", label: "Carteira", color: "var(--color-text)", dash: undefined, width: 2 },
  { key: "cdi", label: "CDI", color: "var(--color-asset-reit)", dash: "6 4", width: 1.5 },
  { key: "ibovespa", label: "Ibovespa", color: "var(--color-asset-etf)", dash: "1.5 3", width: 1.5 },
] as const;

type SeriesKey = (typeof SERIES)[number]["key"];

/**
 * Cinco marcas igualmente espaçadas no eixo Y, sempre passando pelo zero
 * quando ele está no intervalo. O "nice" automático do Recharts, com domínio
 * curto, produz escadas irregulares (2, 1, −1, −3, −5).
 */
function yScale(series: BenchmarkPoint[]): { domain: [number, number]; ticks: number[] } {
  const values = series.flatMap((point) => [point.portfolio, point.cdi, point.ibovespa].filter((value): value is number => value !== null));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const raw = (max - min) / 4 || 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= raw)!;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let tick = low; tick <= high + step / 2; tick += step) ticks.push(Math.round(tick * 1000) / 1000);
  return { domain: [low, high], ticks };
}

function Swatch({ color, dash, width }: { color: string; dash?: string; width: number }) {
  return (
    <svg width="22" height="8" aria-hidden className="shrink-0">
      <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
    </svg>
  );
}

type TooltipProps = { active?: boolean; payload?: { payload?: BenchmarkPoint }[] };

function ComparisonTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="text-13 shadow-tooltip rounded-2xl bg-white px-3 py-2 text-black">
      <p className="mb-1 font-medium">{formatAxisDate(`${point.date}T12:00:00Z`)}</p>
      {SERIES.map((series) =>
        point[series.key] === null ? null : (
          <p key={series.key} className="flex justify-between gap-4">
            <span>{series.label}</span>
            <span className="font-medium">{formatSignedPercent(point[series.key] as number)}</span>
          </p>
        ),
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number | null; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-13 text-text-muted">
        {label}
        {hint && <span className="text-12 block">{hint}</span>}
      </dt>
      <dd className="text-14">{value === null ? <span aria-label="sem dado">—</span> : <Variation value={value} size="md" />}</dd>
    </div>
  );
}

function ComparisonSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-6 lg:flex-row">
      <Skeleton className="min-h-[220px] flex-1 rounded-2xl" />
      <div className="flex flex-col gap-4 lg:w-72">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex justify-between gap-3">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-3.5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Rentabilidade contra CDI e Ibovespa.
 *
 * A linha da carteira é a rentabilidade por cotas (TWR): aporte não conta como
 * ganho, e é a única medida que se compara com índice. A TIR fica ao lado,
 * porque responde outra pergunta — quanto rendeu o dinheiro, pesando quando
 * cada real entrou.
 */
export function BenchmarkComparison({ className }: { className?: string }) {
  const [period, setPeriod] = useState<BenchmarkPeriod>("12m");
  const query = useBenchmarks(period);
  const data = query.data;

  const ticks =
    data?.available && data.series.length > 1
      ? // Recuadas das pontas, como no gráfico de performance: rótulo centrado na borda é cortado.
        [...new Set(Array.from({ length: 5 }, (_, i) => data.series[Math.round((0.06 + (i / 4) * 0.88) * (data.series.length - 1))]!.date))]
      : [];

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 className="text-16 font-medium">Rentabilidade vs. CDI e Ibovespa</h2>
        <SegmentedControl options={PERIODS} value={period} onChange={setPeriod} label="Período da comparação" />
      </div>

      {query.isPending ? (
        <ComparisonSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !data!.available ? (
        data!.reason === "off" ? (
          <EmptyState
            icon={CloudOff}
            title="Cotações desligadas"
            description="Esta instalação roda com MARKET_DATA=off: sem cotações, não há CDI nem Ibovespa para comparar."
          />
        ) : (
          <EmptyState
            icon={LineChartIcon}
            title="Ainda sem histórico"
            description={
              data!.reason === "empty"
                ? "Lance a primeira compra para acompanhar a rentabilidade contra os índices."
                : "Não há dias suficientes neste período. Experimente um período maior."
            }
          />
        )
      ) : (
        (() => {
          const result = data as Extract<typeof data, { available: true }>;
          const scale = yScale(result.series);
          const present = SERIES.filter((series) => series.key === "portfolio" || result.series.some((point) => point[series.key] !== null));
          return (
            <div className="flex flex-1 flex-col gap-6 lg:flex-row">
              <div className="flex min-h-[240px] min-w-0 flex-1 flex-col gap-3">
                <ul className="text-13 text-text-muted flex flex-wrap gap-x-5 gap-y-1">
                  {present.map((series) => (
                    <li key={series.key} className="flex items-center gap-2">
                      <Swatch color={series.color} dash={series.dash} width={series.width} />
                      {series.label}
                    </li>
                  ))}
                </ul>
                <div data-sensitive className="min-h-0 flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={result.series}
                      title={`Rentabilidade da carteira comparada a CDI e Ibovespa ${PERIOD_SPOKEN[period]}`}
                      desc={
                        `Carteira ${formatSignedPercent(result.portfolio.twr ?? 0)}` +
                        (result.cdi !== null ? `, CDI ${formatSignedPercent(result.cdi)}` : "") +
                        (result.ibovespa !== null ? `, Ibovespa ${formatSignedPercent(result.ibovespa)}` : "") +
                        "."
                      }
                      margin={{ top: 8, right: 28, bottom: 0, left: 0 }}
                    >
                      <XAxis
                        dataKey="date"
                        ticks={ticks}
                        interval={0}
                        axisLine={false}
                        tickLine={false}
                        tickMargin={10}
                        tick={{ fill: "var(--color-text-faint)", fontSize: 11 }}
                        tickFormatter={(date: string) => formatAxisDate(`${date}T12:00:00Z`)}
                      />
                      <YAxis
                        width={52}
                        domain={scale.domain}
                        ticks={scale.ticks}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "var(--color-text-faint)", fontSize: 11 }}
                        tickFormatter={(value: number) => formatShare(value, Number.isInteger(value) ? 0 : 1)}
                      />
                      <Tooltip
                        content={<ComparisonTooltip />}
                        cursor={{ stroke: "var(--color-focus)", strokeDasharray: "4 4", strokeWidth: 1 }}
                      />
                      {present.map((series) => (
                        <Line
                          key={series.key}
                          type="linear"
                          dataKey={series.key as SeriesKey}
                          name={series.label}
                          stroke={series.color}
                          strokeWidth={series.width}
                          strokeDasharray={series.dash}
                          dot={false}
                          activeDot={{ r: 3, fill: series.color, stroke: "none" }}
                          connectNulls
                          isAnimationActive={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <dl className="flex flex-col justify-center gap-4 lg:w-72">
                <Stat label="Rentabilidade da carteira" hint="por cotas, sem contar aportes" value={result.portfolio.twr} />
                <Stat
                  label="TIR"
                  hint={result.portfolio.irrAnnual !== null ? "retorno do dinheiro, ao ano" : "retorno do dinheiro, no período"}
                  value={result.portfolio.irrAnnual ?? result.portfolio.irr}
                />
                <Stat label="CDI" value={result.cdi} />
                <Stat label="Ibovespa" value={result.ibovespa} />
                <div className="border-border flex items-baseline justify-between gap-3 border-t pt-4">
                  <dt className="text-13 text-text-muted">% do CDI</dt>
                  <dd data-sensitive className="text-16 font-medium">
                    {result.percentOfCdi === null ? <span aria-label="sem dado">—</span> : formatShare(result.percentOfCdi, 1)}
                  </dd>
                </div>
              </dl>
            </div>
          );
        })()
      )}
    </Card>
  );
}
