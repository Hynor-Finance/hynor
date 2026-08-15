"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { usePerformance } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatAxisDate, formatCurrency } from "@/lib/format";
import type { PerformanceRange } from "@/types/domain";

const RANGES = [
  { value: "1d", label: "1D" },
  { value: "7d", label: "7D" },
  { value: "1m", label: "1M" },
  { value: "1y", label: "1Y" },
  { value: "all", label: "Tudo" },
] as const satisfies readonly { value: PerformanceRange; label: string }[];

/**
 * Rotulos por extenso para o `<title>` do grafico. "1D" resolve na tela, ao
 * lado dos irmaos, mas lido em voz alta fora do contexto nao diz nada.
 */
const RANGE_SPOKEN: Record<PerformanceRange, string> = {
  "1d": "de um dia",
  "7d": "de sete dias",
  "1m": "de um mês",
  "1y": "de um ano",
  all: "completo",
};

const TICK_COUNT = 7;
/** Meia distância entre rótulos: além disso, nenhum rótulo é o mais próximo. */
const TICK_FOCUS_RADIUS = 38;
/** Fração da largura reservada em cada ponta para o rótulo não ser cortado. */
const TICK_INSET = 0.045;

type Point = { at: string; value: number };

/** Resumo falado da serie, para o `<desc>` do SVG. */
function describeSeries(points: Point[]) {
  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last) return "Série sem pontos.";

  return (
    `${points.length} pontos, de ${formatCurrency(first.value)} em ${formatAxisDate(first.at)} ` +
    `a ${formatCurrency(last.value)} em ${formatAxisDate(last.at)}.`
  );
}

function PerformanceSkeleton() {
  return (
    <div className="flex flex-1 flex-col justify-end gap-4">
      <Skeleton className="h-[60%] w-full rounded-2xl" />
      <div className="flex justify-between">
        {Array.from({ length: TICK_COUNT }, (_, i) => (
          <Skeleton key={i} className="h-3 w-12 rounded-full" />
        ))}
      </div>
    </div>
  );
}

/**
 * Tooltip: pill branca com texto preto e bico apontando para o ponto.
 *
 * Fica ancorada no topo do grafico, nao seguindo o ponto verticalmente — e o
 * que o mockup mostra e o que evita que ela dance junto com a serie.
 *
 * Tipagem propria em vez do generico do Recharts: em v3 `TooltipContentProps`
 * nao fecha com a assinatura que `content` espera, e passar o componente como
 * *elemento* (`content={<ValueTooltip />}`) deixa o Recharts injetar as props.
 */
type TooltipProps = { active?: boolean; payload?: { value?: number }[] };

function ValueTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="relative">
      <div className="text-13 shadow-tooltip rounded-full bg-white px-3 py-1.5 font-medium whitespace-nowrap text-black">
        {formatCurrency(payload[0].value ?? 0)}
      </div>
      <div className="absolute top-full left-1/2 size-2 -translate-x-1/2 -translate-y-1 rotate-45 bg-white" />
    </div>
  );
}

/**
 * Rotulo do eixo X.
 *
 * Clareia de `--color-text-faint` para branco quando o cursor passa perto —
 * o "foco progressivo" que percorre o eixo durante a varredura horizontal.
 */
function AxisTick({
  x,
  y,
  payload,
  cursorX,
}: {
  // O Recharts tipa as coordenadas como `string | number`.
  x?: string | number;
  y?: string | number;
  payload?: { value?: string };
  cursorX: number | null;
}) {
  const tickX = Number(x ?? 0);
  const focused = cursorX !== null && Math.abs(tickX - cursorX) < TICK_FOCUS_RADIUS;

  return (
    <text
      x={x}
      y={y}
      dy={12}
      textAnchor="middle"
      className={cn("text-11 transition-colors", focused ? "fill-text" : "fill-text-faint")}
    >
      {formatAxisDate(payload?.value ?? "")}
    </text>
  );
}

export function PortfolioPerformance({ className }: { className?: string }) {
  const [range, setRange] = useState<PerformanceRange>("1m");
  const [cursorX, setCursorX] = useState<number | null>(null);
  const query = usePerformance(range);

  const points: Point[] =
    query.data?.points.map((point) => ({ at: point.at, value: Number(point.value) })) ?? [];

  /**
   * Sete marcas, recuadas das pontas.
   *
   * A série sangra até a borda do card, mas os rótulos não podem: colocados nos
   * índices 0 e n-1 eles ficam centrados na borda do plot e são cortados pela
   * metade. O recuo de 4,5% mantém cada rótulo inteiro dentro do card.
   */
  const ticks = points.length
    ? Array.from({ length: TICK_COUNT }, (_, i) => {
        const t = TICK_INSET + (i / (TICK_COUNT - 1)) * (1 - 2 * TICK_INSET);
        return points[Math.round(t * (points.length - 1))].at;
      })
    : [];

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-16 font-medium">Performance da carteira</h2>
        <SegmentedControl
          options={RANGES}
          value={range}
          onChange={setRange}
          label="Período do gráfico"
        />
      </div>

      {query.isPending ? (
        <PerformanceSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        // Margens negativas: no mockup a série sangra até quase a borda do card.
        <div data-sensitive className="-mx-3 min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              /**
               * O Recharts poe `tabindex="0"` no `<svg>` para oferecer a
               * navegacao por setas entre os pontos — util, mas ele tambem
               * emite um `<title>` vazio, e o resultado e uma parada de foco
               * sem nome no meio da pagina. `title` e `desc` preenchem o nome
               * e a descricao desse mesmo no.
               */
              title={`Performance da carteira, período ${RANGE_SPOKEN[range]}`}
              desc={describeSeries(points)}
              margin={{ top: 28, right: 0, bottom: 0, left: 0 }}
              onMouseMove={(state) => setCursorX(state.activeCoordinate?.x ?? null)}
              onMouseLeave={() => setCursorX(null)}
            >
              <defs>
                <linearGradient id="performance-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--color-text)" stopOpacity={0.08} />
                  <stop offset="0.75" stopColor="var(--color-text)" stopOpacity={0} />
                </linearGradient>
              </defs>

              <XAxis
                dataKey="at"
                ticks={ticks}
                axisLine={false}
                tickLine={false}
                interval={0}
                tick={(props) => <AxisTick {...props} cursorX={cursorX} />}
              />
              {/* Sem eixo Y visível; o domínio existe só para dar folga à série. */}
              <YAxis hide domain={["dataMin - 2000", "dataMax + 2000"]} />

              <Tooltip
                content={<ValueTooltip />}
                cursor={{
                  stroke: "var(--color-focus)",
                  strokeDasharray: "4 4",
                  strokeWidth: 1,
                }}
                // Ancorada no topo: só o eixo horizontal acompanha o cursor.
                position={{ y: 0 }}
                offset={0}
                allowEscapeViewBox={{ x: false, y: true }}
              />

              <Area
                // `linear`, nunca `monotone`: a suavização apagaria o ruído da
                // série, que é justamente a textura que o mockup mostra.
                type="linear"
                dataKey="value"
                stroke="var(--color-text)"
                strokeWidth={1.5}
                fill="url(#performance-fill)"
                dot={false}
                activeDot={{ r: 4, fill: "var(--color-text)", stroke: "none" }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
