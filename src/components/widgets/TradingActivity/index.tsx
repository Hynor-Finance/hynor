"use client";

import { Maximize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { HeatmapModal } from "@/components/widgets/TradingActivity/HeatmapModal";
import { useTradingActivity } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { describeDate } from "@/lib/format";
import type { TradingActivity as TradingActivityData } from "@/types/domain";

/**
 * Geometria do grid: **fluida**.
 *
 * A API manda 53 semanas. O card mostra as mais recentes que cabem: a altura
 * disponível define o tamanho da célula (entre 10 e 22px), a largura define
 * quantas semanas entram, e a célula estica o necessário para a grade fechar
 * exatamente na borda do card. Card estreito, poucos meses; card largo, o ano
 * inteiro — nunca uma grade pequena encostada à esquerda com o resto vazio.
 */
const GAP = 3;
const MIN_CELL = 10;
const MAX_CELL = 22;
/** Faixa dos meses embaixo da grade: margem + linha de texto. */
const LABELS_HEIGHT = 30;

type Fit = { columns: number; cell: number };

function fitGrid(width: number, height: number, rows: number, available: number): Fit {
  // Maior célula que a altura comporta, dentro dos limites.
  const tallest = (height - LABELS_HEIGHT - (rows - 1) * GAP) / rows;
  const byHeight = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor(tallest)));
  const columns = Math.max(1, Math.min(available, Math.floor((width + GAP) / (byHeight + GAP))));
  // Estica para fechar a largura, sem passar da altura nem do teto.
  const stretched = (width - (columns - 1) * GAP) / columns;
  return { columns, cell: Math.max(MIN_CELL, Math.min(stretched, MAX_CELL, Math.max(byHeight, tallest))) };
}

const CELL = 13;

/** Sete tons, do oliva escuríssimo ao amarelo luminoso. */
const LEVEL_COLOR = [
  "bg-heat-0",
  "bg-heat-1",
  "bg-heat-2",
  "bg-heat-3",
  "bg-heat-4",
  "bg-heat-5",
  "bg-heat-6",
] as const;

function HeatmapSkeleton() {
  return (
    <div className="flex flex-1 flex-col justify-between">
      <div
        className="grid grid-flow-col"
        style={{
          gap: GAP,
          gridTemplateRows: `repeat(7, ${CELL}px)`,
          gridTemplateColumns: `repeat(30, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: 210 }, (_, i) => (
          <Skeleton key={i} className="rounded-cell" />
        ))}
      </div>
      <div className="mt-3 flex justify-between">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-2.5 w-6 rounded-full" />
        ))}
      </div>
    </div>
  );
}

function FluidGrid({
  data,
  width,
  height,
  onExpand,
}: {
  data: TradingActivityData;
  width: number;
  height: number;
  onExpand: () => void;
}) {
  /**
   * Foco rotativo: das centenas de celulas, so uma esta na ordem do Tab por
   * vez, e as setas movem entre elas.
   *
   * Sem isto o heatmap sozinho responderia por uma parada de Tab por dia —
   * quem navega por teclado teria de atravessar meses de operacoes, uma tecla por
   * dia, so para chegar ao card seguinte. As celulas continuam sendo
   * `<button>` de verdade, cada uma com seu rotulo; muda so quantas delas o
   * Tab visita.
   */
  const [focusIndex, setFocusIndex] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  function moveFocus(target: number, total: number) {
    const index = Math.max(0, Math.min(total - 1, target));
    setFocusIndex(index);
    gridRef.current?.querySelectorAll("button")[index]?.focus();
  }

  /** Coluna e semana, linha e dia da semana: as setas seguem essa geometria. */
  function onGridKeyDown(event: React.KeyboardEvent, rows: number, total: number) {
    const step = {
      ArrowDown: 1,
      ArrowUp: -1,
      ArrowRight: rows,
      ArrowLeft: -rows,
    }[event.key];

    if (step !== undefined) {
      event.preventDefault();
      moveFocus(focusIndex + step, total);
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      moveFocus(event.key === "Home" ? 0 : total - 1, total);
    }
  }

  const { rows } = data;
  const fit = fitGrid(width, height, rows, data.columns);
  const hidden = data.columns - fit.columns;
  const days = data.days.slice(hidden * rows);
  const labels = data.monthLabels
    .filter((month) => month.column >= hidden)
    .map((month) => ({ ...month, column: month.column - hidden }));
  const focused = Math.min(focusIndex, days.length - 1);

  return (
    <div className="pt-1">
      <div
        ref={gridRef}
        role="group"
        aria-label="Operações por dia. Use as setas para navegar entre os dias."
        onKeyDown={(event) => onGridKeyDown(event, rows, days.length)}
        className="mx-auto grid w-fit grid-flow-col"
        style={{
          gap: GAP,
          gridTemplateRows: `repeat(${rows}, ${fit.cell}px)`,
          gridTemplateColumns: `repeat(${fit.columns}, ${fit.cell}px)`,
        }}
      >
        {days.map((day, index) => (
          <button
            key={day.date}
            type="button"
            tabIndex={index === focused ? 0 : -1}
            onFocus={() => setFocusIndex(index)}
            // `<button>` real, não `<div>`: cada célula é um dado
            // navegável por teclado, com rótulo próprio.
            aria-label={`${describeDate(day.date)}, ${day.trades} ${day.trades === 1 ? "operação" : "operações"}`}
            onClick={onExpand}
            className={cn(
              "rounded-cell transition-transform duration-[var(--duration-hover)] hover:scale-125 hover:shadow-[0_0_0_2px_color-mix(in_srgb,var(--color-text)_25%,transparent)]",
              LEVEL_COLOR[day.level],
            )}
          />
        ))}
      </div>

      {/*
        Mesma grade de colunas do heatmap: cada rótulo começa
        exatamente na coluna em que o mês começa.
      */}
      <div
        className="text-11 text-text-faint mx-auto mt-3 grid w-fit"
        style={{
          columnGap: GAP,
          gridTemplateColumns: `repeat(${fit.columns}, ${fit.cell}px)`,
        }}
      >
        {labels.map((month) => (
          <span
            key={`${month.label}-${month.column}`}
            className="whitespace-nowrap"
            style={{ gridColumnStart: month.column + 1, gridColumnEnd: "span 3", gridRowStart: 1 }}
          >
            {month.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TradingActivity({ className }: { className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const query = useTradingActivity();

  /** Espaço do corpo do card, medido: decide célula e semanas visíveis. */
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const ready = query.isSuccess;
  useEffect(() => {
    const node = areaRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setArea({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready]);

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-16 font-medium">Atividade de negociação</h2>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Abrir detalhamento diário"
          className="text-text-muted hover:text-text shrink-0 transition-colors"
        >
          <Maximize2 size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      {query.isPending ? (
        <HeatmapSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <div ref={areaRef} className="flex min-h-0 flex-1 flex-col justify-center">
          {area && area.width > 0 && (
            <FluidGrid data={query.data} width={area.width} height={area.height} onExpand={() => setExpanded(true)} />
          )}

          <HeatmapModal
            open={expanded}
            onClose={() => setExpanded(false)}
            days={query.data.days}
          />
        </div>
      )}
    </Card>
  );
}
