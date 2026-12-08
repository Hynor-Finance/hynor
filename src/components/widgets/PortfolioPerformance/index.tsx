"use client";

import { LineChart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { usePerformance } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatAxisDate, formatAxisTime, formatCurrency } from "@/lib/format";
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

/**
 * Folga vertical proporcional à amplitude da série.
 *
 * Uma folga fixa em reais achata a curva de uma carteira grande e faz a de
 * uma pequena flutuar no meio do card. 12% da amplitude (ou 0,5% do valor,
 * numa série parada) mantém a forma com respiro nas pontas.
 */
function yDomain(points: Point[]): [number, number] {
  if (points.length === 0) return [0, 1];
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.12 || Math.abs(max) * 0.005 || 1;
  return [min - pad, max + pad];
}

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

/** Altura da pill do valor e folga entre ela e o ponto. */
const PILL_HEIGHT = 28;
// Folga entre o ponto e a pill: com 12px o bico encostava no ponto.
const PILL_GAP = 22;
const PILL_PAD_X = 12;
/** Distância mínima da pill às bordas do gráfico. */
const EDGE = 4;

let measureCanvas: HTMLCanvasElement | null = null;

/**
 * Largura do texto da pill, medida com a fonte real. Sem ela não dá para
 * centralizar a pill no ponto e ainda prendê-la dentro do card.
 */
function textWidth(text: string): number {
  if (typeof document === "undefined") return text.length * 7.6;
  measureCanvas ??= document.createElement("canvas");
  const context = measureCanvas.getContext("2d");
  if (!context) return text.length * 7.6;
  context.font = `550 13px ${getComputedStyle(document.body).fontFamily}`;
  return context.measureText(text).width;
}

/**
 * Ponto ativo com o valor: pill branca com bico, **presa ao ponto**.
 *
 * Desenhada pelo próprio `activeDot` do Recharts, que recebe as coordenadas
 * exatas do ponto (`cx`, `cy`) — o mesmo x do cursor tracejado. O tooltip
 * padrão posiciona pela caixa dele e, perto da borda, vira para o outro lado
 * do cursor: o bico deixava de apontar para o ponto. Aqui a pill centraliza
 * no ponto, encosta na borda quando falta espaço, e o bico continua no x do
 * ponto. Sem lugar acima (ponto no topo), ela desce para baixo dele.
 */
function ActiveMarker({
  cx = 0,
  cy = 0,
  payload,
  chartWidth,
}: {
  cx?: number;
  cy?: number;
  payload?: Point;
  chartWidth: number;
}) {
  if (!payload) return null;
  const label = formatCurrency(payload.value);
  const width = Math.ceil(textWidth(label)) + PILL_PAD_X * 2;
  const left = Math.min(Math.max(cx - width / 2, EDGE), Math.max(EDGE, chartWidth - width - EDGE));
  const above = cy - PILL_GAP - PILL_HEIGHT >= 0;
  const top = above ? cy - PILL_GAP - PILL_HEIGHT : cy + PILL_GAP;
  // O bico nunca sai das curvas da pill, mesmo com ela encostada na borda.
  const beak = Math.min(Math.max(cx - left, PILL_HEIGHT / 2), width - PILL_HEIGHT / 2);

  return (
    <g>
      <circle cx={cx} cy={cy} r={4} fill="var(--color-text)" />
      <foreignObject x={left} y={top - 6} width={width} height={PILL_HEIGHT + 12} className="pointer-events-none overflow-visible">
        <div className="relative pt-1.5" style={{ height: PILL_HEIGHT + 12 }}>
          <div
            className="text-13 shadow-tooltip flex items-center justify-center rounded-full bg-text font-medium whitespace-nowrap text-bg tabular-nums"
            style={{ height: PILL_HEIGHT }}
          >
            {label}
          </div>
          <div
            className="absolute size-2 -translate-x-1/2 rotate-45 bg-text"
            style={{ left: beak, top: above ? PILL_HEIGHT + 2 : 2 }}
          />
        </div>
      </foreignObject>
    </g>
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
  intraday,
}: {
  // O Recharts tipa as coordenadas como `string | number`.
  x?: string | number;
  y?: string | number;
  payload?: { value?: string };
  cursorX: number | null;
  /** 1D: hora no eixo, em vez do dia. */
  intraday: boolean;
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
      {intraday ? formatAxisTime(payload?.value ?? "") : formatAxisDate(payload?.value ?? "")}
    </text>
  );
}

export function PortfolioPerformance({ className }: { className?: string }) {
  const [range, setRange] = useState<PerformanceRange>("1m");
  const [cursorX, setCursorX] = useState<number | null>(null);
  const query = usePerformance(range);

  /** Largura do gráfico, para a pill do valor não sair pela borda. */
  const plotRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const hasPlot = (query.data?.points.length ?? 0) >= 2;
  useEffect(() => {
    const node = plotRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setChartWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasPlot]);

  const points: Point[] =
    query.data?.points.map((point) => ({ at: point.at, value: Number(point.value) })) ?? [];

  /**
   * Sete marcas, recuadas das pontas.
   *
   * A série sangra até a borda do card, mas os rótulos não podem: colocados nos
   * índices 0 e n-1 eles ficam centrados na borda do plot e são cortados pela
   * metade. O recuo de 4,5% mantém cada rótulo inteiro dentro do card — e,
   * num card estreito, onde 4,5% é menos que meio rótulo, 28px no mínimo.
   */
  const inset = chartWidth ? Math.max(TICK_INSET, 28 / chartWidth) : TICK_INSET;
  const ticks = points.length
    ? Array.from({ length: TICK_COUNT }, (_, i) => {
        const t = inset + (i / (TICK_COUNT - 1)) * (1 - 2 * inset);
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
      ) : points.length < 2 ? (
        <EmptyState
          icon={LineChart}
          title="Sem histórico neste período"
          description="A evolução aparece a partir do primeiro lançamento. Experimente um período maior."
        />
      ) : (
        // Margens negativas: no mockup a série sangra até quase a borda do card.
        <div ref={plotRef} data-sensitive className="-mx-3 min-h-0 flex-1">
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
                tick={(props) => <AxisTick {...props} cursorX={cursorX} intraday={range === "1d"} />}
              />
              {/* Sem eixo Y visível; o domínio existe só para dar folga à série. */}
              <YAxis hide domain={yDomain(points)} />

              {/*
                Só o cursor tracejado: o valor é desenhado no ponto ativo
                (`ActiveMarker`), que sabe onde o ponto está de verdade.
              */}
              <Tooltip
                content={() => null}
                cursor={{
                  stroke: "var(--color-focus)",
                  strokeDasharray: "4 4",
                  strokeWidth: 1,
                }}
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
                activeDot={(props: { cx?: number; cy?: number; payload?: Point }) => (
                  <ActiveMarker cx={props.cx} cy={props.cy} payload={props.payload} chartWidth={chartWidth} />
                )}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
