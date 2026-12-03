"use client";

import { Maximize2 } from "lucide-react";
import { useRef, useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { HeatmapModal } from "@/components/widgets/TradingActivity/HeatmapModal";
import { useTradingActivity } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { describeDate } from "@/lib/format";

/**
 * Geometria do grid.
 *
 * A especificação pedia célula de 14px com gap de 4: 30 × 14 + 29 × 4 = 536px,
 * e a área útil do card tem 489. Não cabia.
 *
 * O mockup resolve com células de 20px e **21 colunas** — mas 21 colunas × 7
 * linhas são 21 semanas, ou 4,8 meses, o que contradiz os sete rótulos de mês
 * desenhados no próprio mockup. Num heatmap de contribuição as linhas são os
 * dias da semana, então sete meses exigem 30 colunas.
 *
 * 13px com gap 3 dá 477px: cabe, e preserva a janela de sete meses que tanto o
 * texto quanto os rótulos do mockup afirmam.
 */
const CELL = 13;
const GAP = 3;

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
          gridTemplateColumns: `repeat(30, ${CELL}px)`,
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

export function TradingActivity({ className }: { className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const query = useTradingActivity();

  /**
   * Foco rotativo: das 210 celulas, so uma esta na ordem do Tab por vez, e as
   * setas movem entre elas.
   *
   * Sem isto o heatmap sozinho responde por 210 paradas de Tab — quem navega
   * por teclado teria de atravessar sete meses de operacoes, uma tecla por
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
        // Célula quadrada de 13px deixa folga vertical no card; centralizar o
        // bloco é preferível a esticar as células e perder o formato quadrado.
        <div className="flex flex-1 flex-col justify-center">
          {/* Rolagem horizontal quando o card encolhe: as células nunca comprimem,
              porque comprimir destrói a leitura da escala de intensidade. */}
          {/*
            `pt-1` sem `pb-1`: a folga de 1px existe para o anel de hover da
            celula nao ser cortado pela rolagem, e embaixo quem da essa folga
            passou a ser a margem dos rotulos de mes, que agora rolam junto.
            Manter as duas somaria 4px e deslocaria o bloco inteiro, que e
            centralizado no card.
          */}
          <div className="relative -mx-1 overflow-x-auto px-1 pt-1">
            <div
              ref={gridRef}
              role="group"
              aria-label="Operações por dia. Use as setas para navegar entre os dias."
              onKeyDown={(event) =>
                onGridKeyDown(event, query.data.rows, query.data.days.length)
              }
              className="grid w-fit grid-flow-col"
              style={{
                gap: GAP,
                gridTemplateRows: `repeat(${query.data.rows}, ${CELL}px)`,
                gridTemplateColumns: `repeat(${query.data.columns}, ${CELL}px)`,
              }}
            >
              {query.data.days.map((day, index) => (
                <button
                  key={day.date}
                  type="button"
                  tabIndex={index === focusIndex ? 0 : -1}
                  onFocus={() => setFocusIndex(index)}
                  // `<button>` real, não `<div>`: cada célula é um dado
                  // navegável por teclado, com rótulo próprio.
                  aria-label={`${describeDate(day.date)}, ${day.trades} ${day.trades === 1 ? "operação" : "operações"}`}
                  onClick={() => setExpanded(true)}
                  className={cn(
                    "rounded-cell transition-transform duration-[var(--duration-hover)] hover:scale-125 hover:shadow-[0_0_0_2px_rgb(255_255_255/0.25)]",
                    LEVEL_COLOR[day.level],
                  )}
                />
              ))}
            </div>

            {/*
              Mesma grade de colunas do heatmap: cada rótulo começa exatamente
              na coluna em que o mês começa. Com `justify-between` eles ficariam
              espalhados por igual e deixariam de apontar para o próprio mês.

              Dentro do mesmo contêiner de rolagem que a grade, e não ao lado:
              rolando separados, o rótulo deixaria de apontar para o próprio mês
              no primeiro arrasto horizontal.
            */}
            <div
              // `mt-4` e nao `mt-3`: dentro do contêiner de rolagem os 4px de
              // `py-1` deixaram de separar a grade dos rotulos, e sem a
              // compensacao a faixa de meses sobe 4px em relacao ao mockup.
              className="text-11 text-text-faint mt-4 grid w-fit"
              style={{
                columnGap: GAP,
                gridTemplateColumns: `repeat(${query.data.columns}, ${CELL}px)`,
              }}
            >
              {query.data.monthLabels.map((month) => (
                <span
                  key={`${month.label}-${month.column}`}
                  style={{ gridColumnStart: month.column + 1, gridColumnEnd: "span 3" }}
                >
                  {month.label}
                </span>
              ))}
            </div>
          </div>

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
