"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Check, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { ResizeHandle, type HandlePlacement } from "@/components/layout/ResizeHandle";
import { SortableSlot } from "@/components/layout/SortableSlot";
import { MarketHighlights } from "@/components/widgets/MarketHighlights";
import { MarketSentiment } from "@/components/widgets/MarketSentiment";
import { PortfolioCard } from "@/components/widgets/PortfolioCard";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { TradingActivity } from "@/components/widgets/TradingActivity";
import { QuickActions } from "@/components/widgets/QuickActions";
import { RecentActivity } from "@/components/widgets/RecentActivity";
import { Card } from "@/components/ui/Card";
import {
  COLUMNS,
  MIN_HEIGHT,
  MIN_SPAN,
  handleSide,
  neighborColumn,
  shiftDivider,
  shiftSpan,
  type Column,
} from "@/lib/bento-resize";
import { cn } from "@/lib/cn";
import { useLayoutStore, useWidgetOrder } from "@/stores/layout-store";

/**
 * Bento grid.
 *
 * Dez colunas com spans 3 / 4 / 3 e gap de 16px. As proporcoes vieram de
 * medicao direta do mockup (colunas de 411 / 537 / 393 px num comp de 1448),
 * nao das "doze colunas 4/5/3" do texto original — ver `docs/02-layout.md`.
 *
 * Tres colunas flex, cada uma repartindo a altura entre os seus cards. Com
 * os oito visiveis, esquerda e central alinham em tres linhas e a direita
 * divide a altura entre portfolio e atividades — exatamente como no mockup.
 * Ocultar um widget faz os outros ocuparem o espaco (ver `POSITIONS`).
 *
 * **Posicoes e widgets sao listas separadas.** `POSITIONS` e a geometria das
 * oito posicoes; a ordem persistida diz qual widget ocupa cada uma. Arrastar
 * reordena a segunda lista, nunca a primeira.
 */

type WidgetEntry = {
  id: string;
  title: string;
  /** Widget real. Ausente = ainda é placeholder. */
  render?: React.ComponentType<{ className?: string }>;
  /** Texto do placeholder, para as posições ainda não implementadas. */
  note?: string;
  /** Menor altura em que o conteudo cabe, em px. Padrao: `MIN_HEIGHT`. */
  minHeight?: number;
  /** Menor largura, em unidades do grid. Padrao: `MIN_SPAN`. */
  minSpan?: number;
};

/**
 * Ordem padrao dos widgets, identica ao mockup. Tambem e a ordem que um
 * usuario sem nada persistido recebe — e o array de fallback do
 * `resolveOrder`.
 */
export const CATALOG: WidgetEntry[] = [
  { id: "portfolio", title: "Meu portfólio", render: PortfolioCard, minHeight: 380, minSpan: 3 },
  { id: "recent-activity", title: "Últimas atividades", render: RecentActivity, minHeight: 200 },
  { id: "sentiment", title: "Sentimento do mercado", render: MarketSentiment, minHeight: 240 },
  {
    id: "performance",
    title: "Performance da carteira",
    render: PortfolioPerformance,
    minHeight: 220,
    minSpan: 3,
  },
  {
    id: "protection",
    title: "Proteja seu patrimônio",
    note: "Etapa 8 adiada · conteúdo a definir",
  },
  { id: "trading-activity", title: "Atividade de negociação", render: TradingActivity, minHeight: 200 },
  { id: "quick-actions", title: "Ações rápidas", render: QuickActions, minHeight: 190 },
  {
    id: "market-highlights",
    title: "Destaques do mercado",
    render: MarketHighlights,
    minHeight: 210,
    minSpan: 3,
  },
];

const CATALOG_IDS = CATALOG.map((widget) => widget.id);


/**
 * As oito posicoes, cada uma com sua coluna e seu peso de altura.
 *
 * **Nao ha mais vaga fixa.** Cada coluna e uma pilha flex: os cards repartem a
 * altura dela na proporcao do peso. Ocultar um widget leva o peso dele a zero
 * com transicao, e os vizinhos da mesma coluna crescem para ocupar o espaco.
 * Coluna que fica vazia encolhe ate sumir, e as outras duas alargam.
 *
 * Os pesos sao as alturas medidas no mockup: 328 / 268 / 219 nas colunas
 * esquerda e central (iguais, para os cards alinharem em linha) e 526 : 299 na
 * direita. Com todos visiveis, o painel e o mesmo de antes.
 */
const POSITIONS: { column: Column; weight: number; mobile: string }[] = [
  { column: "right", weight: 526, mobile: "min-h-[280px]" },
  { column: "right", weight: 299, mobile: "min-h-[220px]" },
  { column: "left", weight: 328, mobile: "min-h-[200px]" },
  { column: "center", weight: 328, mobile: "min-h-[200px]" },
  { column: "left", weight: 268, mobile: "min-h-[200px]" },
  { column: "center", weight: 268, mobile: "min-h-[200px]" },
  { column: "left", weight: 219, mobile: "min-h-[200px]" },
  { column: "center", weight: 219, mobile: "min-h-[200px]" },
];

/** Largura de cada coluna em frações das dez do grid: 3 / 4 / 3. */
const COLUMN_SPAN: Record<Column, number> = { left: 3, center: 4, right: 3 };

/**
 * Ordem no DOM. A direita vem primeiro porque abaixo de `lg` as colunas viram
 * `display: contents`, a ordem do DOM passa a ser a visual, e no celular o
 * patrimonio deve abrir a tela.
 */
const DOM_COLUMNS: Column[] = ["right", "left", "center"];

/** Posicao no grid de `lg`, independente da ordem do DOM. */
const COLUMN_PLACE: Record<Column, string> = {
  left: "lg:col-start-1",
  center: "lg:col-start-2",
  right: "lg:col-start-3",
};

function PlaceholderCard({
  title,
  note,
  className,
}: {
  title: string;
  note?: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 font-medium">{title}</h2>
      <p className="text-13 text-text-muted mt-1">{note}</p>
    </Card>
  );
}

const SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Para reordenar os widgets, pressione a barra de espaço. " +
    "Use as setas para escolher a nova posição, espaço para confirmar e Esc para cancelar.",
};

type Gesture = {
  id: string;
  column: Column;
  placement: HandlePlacement;
  neighbor: Column | null;
  spans: { span: number; neighbor: number };
  /** Largura de uma unidade do grid, em px. */
  unit: number;
  /** Altura de cada card da coluna no inicio do gesto. */
  heights: Record<string, number>;
  upper: { id: string; min: number } | null;
  lower: { id: string; min: number } | null;
  /** Posicao da divisa movida, e das divisas das outras colunas (o ima). */
  edge: number;
  targets: number[];
  x: number;
  y: number;
};

export function BentoGrid() {
  const order = useWidgetOrder(CATALOG_IDS);
  const setOrder = useLayoutStore((state) => state.setOrder);
  const hidden = useLayoutStore((state) => state.hidden);
  const setHidden = useLayoutStore((state) => state.setHidden);
  const spans = useLayoutStore((state) => state.spans);
  const heights = useLayoutStore((state) => state.heights);
  const setSpans = useLayoutStore((state) => state.setSpans);
  const setHeights = useLayoutStore((state) => state.setHeights);
  const resetSizes = useLayoutStore((state) => state.resetSizes);
  const editing = useLayoutStore((state) => state.editing);
  const setEditing = useLayoutStore((state) => state.setEditing);

  const gridRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());
  /** Medidas do inicio do gesto. Ref, e nao estado: so os handlers leem. */
  const gesture = useRef<Gesture | null>(null);
  /** Widget sendo redimensionado e o tamanho a mostrar sobre ele. */
  const [resizing, setResizing] = useState<{ id: string; label: string } | null>(null);

  /** Esc sai do modo de edicao; sair da pagina tambem. */
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !gesture.current) setEditing(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editing, setEditing]);

  useEffect(() => () => setEditing(false), [setEditing]);

  const sensors = useSensors(
    /**
     * Os 8px sao obrigatorios: sem eles, clicar num botao dentro do card —
     * trocar o periodo do grafico, abrir o heatmap — vira inicio de arraste.
     */
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const titleOf = useMemo(() => {
    const byId = new Map(CATALOG.map((widget) => [widget.id, widget.title]));
    return (id: string) => byId.get(id) ?? id;
  }, []);

  const announcements: Announcements = useMemo(() => {
    const total = order.length;
    const positionOf = (id: string) => order.indexOf(id) + 1;

    return {
      onDragStart: ({ active }) =>
        `${titleOf(String(active.id))} suspenso, na posição ${positionOf(String(active.id))} de ${total}.`,
      onDragOver: ({ active, over }) =>
        over
          ? `${titleOf(String(active.id))} sobre a posição ${positionOf(String(over.id))} de ${total}.`
          : `${titleOf(String(active.id))} fora de qualquer posição.`,
      onDragEnd: ({ active, over }) =>
        over
          ? `${titleOf(String(active.id))} movido para a posição ${positionOf(String(over.id))} de ${total}.`
          : `${titleOf(String(active.id))} solto na posição original.`,
      onDragCancel: ({ active }) =>
        `Movimentação de ${titleOf(String(active.id))} cancelada. O widget voltou para a posição ${positionOf(String(active.id))} de ${total}.`,
    };
  }, [order, titleOf]);

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;

    const from = order.indexOf(String(active.id));
    const to = order.indexOf(String(over.id));
    if (from < 0 || to < 0) return;

    setOrder(arrayMove(order, from, to));
  }

  const hiddenSet = new Set(hidden);
  const placed = order.flatMap((id, index) => {
    const widget = CATALOG.find((entry) => entry.id === id);
    const position = POSITIONS[index];
    return widget && position ? [{ widget, position, hidden: hiddenSet.has(id) }] : [];
  });

  const visibleIn = (column: Column) =>
    placed.some((item) => item.position.column === column && !item.hidden);
  const visibleColumns = COLUMNS.filter(visibleIn);
  const spanOf = (column: Column) => spans[column] ?? COLUMN_SPAN[column];
  const heightOf = (item: (typeof placed)[number]) =>
    heights[item.widget.id] ?? item.position.weight;

  /**
   * Frações das colunas. Coluna sem nenhum card visivel vai a `0fr`: o
   * `grid-template-columns` interpola entre listas do mesmo tamanho, entao
   * ela encolhe com transicao em vez de sumir de uma vez.
   */
  const template = COLUMNS.map((column) => `${visibleIn(column) ? spanOf(column) : 0}fr`).join(" ");

  const stack = (column: Column) =>
    placed.filter((item) => item.position.column === column && !item.hidden);

  const minSpanOf = (column: Column) =>
    Math.max(MIN_SPAN, ...stack(column).map((item) => item.widget.minSpan ?? MIN_SPAN));

  /** Altura util do card: a celula menos o meio-gutter de cima e de baixo. */
  const measure = (id: string) => {
    const cell = cellRefs.current.get(id);
    if (!cell) return 0;
    const style = getComputedStyle(cell);
    return cell.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  };

  /** Onde a alca de cada card fica, e o que ela move. */
  function placementOf(id: string, column: Column): HandlePlacement {
    const neighbor = neighborColumn(column, visibleColumns);
    const cards = stack(column);
    const index = cards.findIndex((item) => item.widget.id === id);
    return {
      side: neighbor ? handleSide(column, neighbor) : null,
      edge: cards.length < 2 ? null : index < cards.length - 1 ? "bottom" : "top",
    };
  }

  function sizeLabel(column: Column, height: number, spanValue = spanOf(column)): string {
    const total = visibleColumns.reduce((sum, item) => sum + spanOf(item), 0);
    return `Largura ${spanValue}/${total} · Altura ${Math.round(height)} px`;
  }

  function begin(id: string, column: Column): Gesture | null {
    const grid = gridRef.current;
    if (!grid) return null;

    const placement = placementOf(id, column);
    const cards = stack(column);
    const index = cards.findIndex((item) => item.widget.id === id);
    // A divisa e entre `upper` e `lower`; na alca de cima, o card e o de baixo.
    const upper = placement.edge === "top" ? cards[index - 1] : cards[index];
    const lower = placement.edge === "top" ? cards[index] : cards[index + 1];
    const neighbor = neighborColumn(column, visibleColumns);

    const upperCell = upper ? cellRefs.current.get(upper.widget.id) : undefined;

    return {
      id,
      column,
      placement,
      neighbor,
      spans: { span: spanOf(column), neighbor: neighbor ? spanOf(neighbor) : 0 },
      unit: grid.clientWidth / visibleColumns.reduce((sum, item) => sum + spanOf(item), 0),
      heights: Object.fromEntries(cards.map((item) => [item.widget.id, measure(item.widget.id)])),
      upper: upper && lower ? { id: upper.widget.id, min: upper.widget.minHeight ?? MIN_HEIGHT } : null,
      lower: upper && lower ? { id: lower.widget.id, min: lower.widget.minHeight ?? MIN_HEIGHT } : null,
      edge: upperCell?.getBoundingClientRect().bottom ?? 0,
      // Divisas das outras colunas: o ima que realinha os cards em linha.
      targets: visibleColumns
        .filter((item) => item !== column)
        .flatMap((item) => stack(item).slice(0, -1))
        .map((item) => cellRefs.current.get(item.widget.id)?.getBoundingClientRect().bottom ?? NaN)
        .filter(Number.isFinite),
      x: 0,
      y: 0,
    };
  }

  /** Aplica um deslocamento em px desde o inicio do gesto. */
  function apply(g: Gesture, dx: number, dy: number, snap: boolean) {
    let spanValue = g.spans.span;

    if (g.placement.side && g.neighbor) {
      const direction = g.placement.side === "right" ? 1 : -1;
      const [next, rest] = shiftSpan(
        g.spans.span,
        g.spans.neighbor,
        (dx / g.unit) * direction,
        minSpanOf(g.column),
        minSpanOf(g.neighbor),
      );
      spanValue = next;
      if (next !== spanOf(g.column)) setSpans({ [g.column]: next, [g.neighbor]: rest });
    }

    let height = g.heights[g.id] ?? 0;

    if (g.upper && g.lower) {
      const [above, below] = shiftDivider(
        g.heights[g.upper.id],
        g.heights[g.lower.id],
        dy,
        g.upper.min,
        g.lower.min,
        snap ? { edge: g.edge, targets: g.targets } : undefined,
      );
      // Congela os outros cards da coluna nas alturas medidas: o peso flex
      // passa a ser a altura de cada um, e so o par muda.
      setHeights({ ...g.heights, [g.upper.id]: above, [g.lower.id]: below });
      height = g.id === g.upper.id ? above : below;
    }

    setResizing({ id: g.id, label: sizeLabel(g.column, height, spanValue) });
  }

  function onHandlePointerDown(event: React.PointerEvent<HTMLButtonElement>, id: string, column: Column) {
    // Sem isto o mesmo gesto viraria arraste do card no dnd-kit.
    event.stopPropagation();
    event.preventDefault();
    const g = begin(id, column);
    if (!g) return;
    g.x = event.clientX;
    g.y = event.clientY;
    gesture.current = g;
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizing({ id, label: sizeLabel(column, g.heights[id] ?? 0) });
  }

  function onHandlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g) return;
    apply(g, event.clientX - g.x, event.clientY - g.y, true);
  }

  function onHandlePointerUp() {
    gesture.current = null;
    setResizing(null);
  }

  /** Setas: uma unidade de largura, ou 24px de altura, por toque. */
  function onHandleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, id: string, column: Column) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const g = begin(id, column);
    if (!g) return;
    apply(g, step[0] * g.unit, step[1], false);
    // O rotulo some sozinho depois de um instante sem tecla.
    window.clearTimeout(labelTimer.current);
    labelTimer.current = window.setTimeout(() => setResizing(null), 1200);
  }

  const labelTimer = useRef<number | undefined>(undefined);

  const allHidden = placed.every((item) => item.hidden);

  return (
    <DndContext
      /**
       * Id fixo, e nao o gerado pelo dnd-kit.
       *
       * O gerador dele e um contador em escopo de modulo. No servidor esse
       * modulo vive entre requisicoes, entao o `aria-describedby` sai com um
       * numero diferente a cada render, enquanto o cliente comeca do zero — e
       * o React descarta a arvore hidratada por divergencia de atributo.
       */
      id="bento"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
    >
      <SortableContext
        items={order}
        /**
         * Estrategia nula: nenhum vizinho se desloca durante o gesto. As
         * estrategias prontas deslocam supondo itens de tamanho parecido, e
         * aqui as posicoes vao de 219 a 530px de altura. O alvo do drop e
         * indicado por contorno, em `SortableSlot`.
         */
        strategy={() => null}
      >
        {allHidden ? (
          <div className="border-border rounded-card text-13 text-text-muted flex min-h-[320px] flex-col items-center justify-center gap-1 border border-dashed p-6 text-center">
            <p className="text-14 text-text font-medium">Seu painel está vazio</p>
            <p>Use “Adicionar widget”, no topo, para trazer os cards de volta.</p>
          </div>
        ) : (
          /*
            O espaco entre cards e padding de cada celula, e nao `gap`: um
            `gap` continuaria reservado ao lado de uma coluna em `0fr` e acima
            de um card recolhido. Padding vai a zero junto com eles. As margens
            negativas devolvem a borda externa ao alinhamento do container.
          */
          <div
            ref={gridRef}
            style={{ "--bento-columns": template } as React.CSSProperties}
            className={cn(
              "gap-gutter grid grid-cols-1 sm:grid-cols-2",
              "lg:-m-[calc(var(--spacing-gutter)/2)] lg:min-h-[863px] lg:gap-0",
              "lg:grid-cols-[var(--bento-columns)]",
              "transition-[grid-template-columns] duration-[var(--duration-bento)] ease-[var(--ease-out-expressive)]",
              // Durante o gesto o card segue o ponteiro, sem atraso.
              resizing && "transition-none [&_*]:transition-none",
            )}
          >
            {DOM_COLUMNS.map((column) => {
              const filled = visibleIn(column);

              return (
                <div
                  key={column}
                  className={cn(
                    "contents lg:row-start-1 lg:flex lg:min-w-0 lg:flex-col",
                    "lg:transition-[padding] lg:duration-[var(--duration-bento)]",
                    COLUMN_PLACE[column],
                    filled ? "lg:px-[calc(var(--spacing-gutter)/2)]" : "lg:px-0",
                  )}
                >
                  {placed
                    .filter((item) => item.position.column === column)
                    .map(({ widget, position, hidden: isHidden }) => (
                      <div
                        key={widget.id}
                        ref={(node) => {
                          if (node) cellRefs.current.set(widget.id, node);
                          else cellRefs.current.delete(widget.id);
                        }}
                        inert={isHidden}
                        aria-hidden={isHidden || undefined}
                        style={{ flexGrow: isHidden ? 0 : heightOf({ widget, position, hidden: isHidden }) }}
                        className={cn(
                          "min-w-0 lg:basis-0",
                          "lg:transition-[flex-grow,padding,opacity,scale] lg:duration-[var(--duration-bento)] lg:ease-[var(--ease-out-expressive)]",
                          isHidden
                            ? "max-lg:hidden lg:min-h-0 lg:scale-95 lg:overflow-hidden lg:py-0 lg:opacity-0"
                            : cn(position.mobile, "lg:min-h-0 lg:py-[calc(var(--spacing-gutter)/2)]"),
                        )}
                      >
                        <SortableSlot
                          id={widget.id}
                          title={widget.title}
                          disabled={isHidden}
                          className="h-full"
                          onHide={() => setHidden(widget.id, true)}
                          editing={editing}
                          onToggleEdit={() => setEditing(true)}
                          jiggleDelay={`${-(order.indexOf(widget.id) * 90)}ms`}
                          handle={
                            <ResizeHandle
                              title={widget.title}
                              placement={placementOf(widget.id, column)}
                              label={resizing?.id === widget.id ? resizing.label : null}
                              active={resizing?.id === widget.id}
                              onPointerDown={(event) => onHandlePointerDown(event, widget.id, column)}
                              onPointerMove={onHandlePointerMove}
                              onPointerUp={onHandlePointerUp}
                              onKeyDown={(event) => onHandleKeyDown(event, widget.id, column)}
                            />
                          }
                        >
                          {widget.render ? (
                            <widget.render className="h-full w-full" />
                          ) : (
                            <PlaceholderCard
                              title={widget.title}
                              note={widget.note}
                              className="h-full w-full"
                            />
                          )}
                        </SortableSlot>
                      </div>
                    ))}
                </div>
              );
            })}
          </div>
        )}

        {editing && (
          <div
            role="toolbar"
            aria-label="Edição do painel"
            className="shadow-dock bg-surface-dock border-border drop-in fixed bottom-32 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border py-2 ps-5 pe-2"
          >
            <p className="text-13 text-text-muted me-2 max-lg:hidden">
              Arraste o card para mover e o canto para redimensionar
            </p>
            <button
              type="button"
              onClick={resetSizes}
              className="text-13 border-border hover:border-focus press flex h-9 items-center gap-1.5 rounded-full border px-4 font-medium whitespace-nowrap"
            >
              <RotateCcw size={14} strokeWidth={2} aria-hidden />
              Tamanhos originais
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-13 bg-text text-bg press flex h-9 items-center gap-1.5 rounded-full px-4 font-medium hover:opacity-90"
            >
              <Check size={14} strokeWidth={2.5} aria-hidden />
              Concluir
            </button>
          </div>
        )}
      </SortableContext>
    </DndContext>
  );
}
