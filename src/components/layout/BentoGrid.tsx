"use client";

import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  pointerWithin,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragOverEvent,
  type DragStartEvent,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Check, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ResizeHandle, type HandlePlacement } from "@/components/layout/ResizeHandle";
import { SortableSlot } from "@/components/layout/SortableSlot";
import { DividendsSummary } from "@/components/widgets/DividendsSummary";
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
import { swapPreview } from "@/lib/layout-order";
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
  { id: "recent-activity", title: "Últimas atividades", render: RecentActivity, minHeight: 220 },
  { id: "sentiment", title: "Sentimento do mercado", render: MarketSentiment, minHeight: 240 },
  {
    id: "performance",
    title: "Performance da carteira",
    render: PortfolioPerformance,
    minHeight: 220,
    minSpan: 3,
  },
  // No lugar do antigo "Proteja seu patrimônio", que era só um enfeite.
  { id: "dividends", title: "Proventos", render: DividendsSummary, minHeight: 200 },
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

  /**
   * Arraste em curso: o widget, a ordem do inicio do gesto e o card sob o
   * ponteiro. A previa e derivada disto a cada render — nada e gravado ate
   * soltar.
   */
  const [drag, setDrag] = useState<{ active: string; base: string[]; over: string | null } | null>(null);

  /**
   * Esc, ou clique fora do card em edicao e da barra, sai do modo. O lapis de
   * outro card para a propagacao do proprio clique, entao trocar de card nao
   * passa por aqui.
   */
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !gesture.current) setEditing(null);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (target.closest(`[data-bento-cell="${editing}"], [data-bento-toolbar]`)) return;
      setEditing(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [editing, setEditing]);

  useEffect(() => () => setEditing(null), [setEditing]);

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

  /** O que a tela mostra: a previa durante o arraste, a ordem salva fora dele. */
  const shown = drag ? swapPreview(drag.base, drag.active, drag.over) : order;

  function onDragStart({ active }: DragStartEvent) {
    setDrag({ active: String(active.id), base: order, over: null });
  }

  function onDragOver({ active, over }: DragOverEvent) {
    // Sobre o proprio contorno, ou no vao entre cards: a previa fica como
    // esta. Voltar a ordem a cada vao faria o painel piscar no caminho.
    if (!over || over.id === active.id) return;
    setDrag((current) => (current ? { ...current, over: String(over.id) } : current));
  }

  function onDragEnd() {
    if (drag && shown.some((id, index) => id !== order[index])) setOrder(shown);
    setDrag(null);
  }

  /**
   * Os cards que trocam de lugar deslizam ate o novo, em vez de saltar
   * (tecnica FLIP): mede onde cada um estava, onde ficou, e anima a
   * diferenca. So quando a ordem muda — mostrar, ocultar e redimensionar ja
   * tem transicao propria.
   */
  const orderKey = shown.join("|");
  const lastOrderKey = useRef(orderKey);
  const lastRects = useRef(new Map<string, DOMRect>());

  useLayoutEffect(() => {
    const moved = lastOrderKey.current !== orderKey;
    lastOrderKey.current = orderKey;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rects = new Map<string, DOMRect>();

    cellRefs.current.forEach((cell, id) => {
      if (moved) cell.getAnimations().forEach((animation) => animation.cancel());
      const rect = cell.getBoundingClientRect();
      rects.set(id, rect);

      const before = lastRects.current.get(id);
      if (!moved || still || !before || rect.width === 0) return;
      const dx = before.left - rect.left;
      const dy = before.top - rect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      cell.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
        { duration: 300, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
      );
    });

    lastRects.current = rects;
  });

  const hiddenSet = new Set(hidden);
  const placed = shown.flatMap((id, index) => {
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
  const draggedWidget = drag ? CATALOG.find((entry) => entry.id === drag.active) : undefined;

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
      /*
        O alvo e o card sob o ponteiro, nao o de centro mais proximo: com
        cards de tamanhos tao diferentes, "mais proximo" escolheria um vizinho
        que o usuario nem esta apontando.
      */
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDrag(null)}
      // A previa move os cards durante o gesto: os alvos precisam ser
      // remedidos a cada passo, ou o ponteiro miraria posicoes antigas.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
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
              /*
                Altura do painel acompanha a janela: o que sobra abaixo do
                header e acima da folga do rodape, ate 863 (a altura do
                mockup). Quem segura o minimo e o piso de cada card
                (`--cell-min`): o painel so passa da tela quando os cards nao
                cabem nela. Fixo em 863, a
                110% de zoom ou num notebook de 768px o painel passava da tela
                e o card de cima ocupava tudo.
              */
              "lg:-m-[calc(var(--spacing-gutter)/2)] lg:gap-0",
              "lg:min-h-[clamp(420px,calc(100dvh-var(--header-h)-var(--main-pb)),863px)]",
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
                        data-bento-cell={widget.id}
                        inert={isHidden}
                        aria-hidden={isHidden || undefined}
                        style={{
                          flexGrow: isHidden ? 0 : heightOf({ widget, position, hidden: isHidden }),
                          // Piso do card: com o painel mais baixo em tela pequena,
                          // nenhum card encolhe abaixo do que o conteudo precisa.
                          "--cell-min": `${widget.minHeight ?? MIN_HEIGHT}px`,
                        } as React.CSSProperties}
                        className={cn(
                          "min-w-0 lg:basis-0",
                          "lg:transition-[flex-grow,padding,opacity,scale] lg:duration-[var(--duration-bento)] lg:ease-[var(--ease-out-expressive)]",
                          isHidden
                            ? "max-lg:hidden lg:min-h-0 lg:scale-95 lg:overflow-hidden lg:py-0 lg:opacity-0"
                            : cn(
                                position.mobile,
                                "lg:min-h-[calc(var(--cell-min)+var(--spacing-gutter))] lg:py-[calc(var(--spacing-gutter)/2)]",
                              ),
                        )}
                      >
                        <SortableSlot
                          id={widget.id}
                          title={widget.title}
                          disabled={isHidden}
                          className="h-full"
                          onHide={() => setHidden(widget.id, true)}
                          editing={editing === widget.id}
                          onToggleEdit={() => setEditing(widget.id)}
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

        {/*
          Copia do card que segue o ponteiro. O original fica parado no lugar
          previsto, como contorno — e assim que o usuario ve onde vai cair.
        */}
        <DragOverlay dropAnimation={{ duration: 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }}>
          {draggedWidget ? (
            <div className="shadow-dock rounded-card h-full w-full rotate-1 cursor-grabbing">
              {draggedWidget.render ? (
                <draggedWidget.render className="h-full w-full" />
              ) : (
                <PlaceholderCard title={draggedWidget.title} note={draggedWidget.note} className="h-full w-full" />
              )}
            </div>
          ) : null}
        </DragOverlay>

        {editing && (
          <div
            data-bento-toolbar
            role="toolbar"
            aria-label="Edição do painel"
            className="shadow-dock bg-surface-dock border-border drop-in fixed bottom-32 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border py-2 ps-5 pe-2"
          >
            <p className="text-13 text-text-muted me-2 max-lg:hidden">
              <span className="text-text font-medium">{titleOf(editing)}</span> · arraste o canto
              para redimensionar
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
              onClick={() => setEditing(null)}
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
