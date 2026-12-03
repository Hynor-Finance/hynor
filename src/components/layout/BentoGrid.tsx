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
import { useMemo } from "react";

import { SortableSlot } from "@/components/layout/SortableSlot";
import { MarketHighlights } from "@/components/widgets/MarketHighlights";
import { MarketSentiment } from "@/components/widgets/MarketSentiment";
import { PortfolioCard } from "@/components/widgets/PortfolioCard";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { TradingActivity } from "@/components/widgets/TradingActivity";
import { QuickActions } from "@/components/widgets/QuickActions";
import { RecentActivity } from "@/components/widgets/RecentActivity";
import { Card } from "@/components/ui/Card";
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
};

/**
 * Ordem padrao dos widgets, identica ao mockup. Tambem e a ordem que um
 * usuario sem nada persistido recebe — e o array de fallback do
 * `resolveOrder`.
 */
export const CATALOG: WidgetEntry[] = [
  { id: "portfolio", title: "Meu portfólio", render: PortfolioCard },
  { id: "recent-activity", title: "Últimas atividades", render: RecentActivity },
  { id: "sentiment", title: "Sentimento do mercado", render: MarketSentiment },
  { id: "performance", title: "Performance da carteira", render: PortfolioPerformance },
  {
    id: "protection",
    title: "Proteja seu patrimônio",
    note: "Etapa 8 adiada · conteúdo a definir",
  },
  { id: "trading-activity", title: "Atividade de negociação", render: TradingActivity },
  { id: "quick-actions", title: "Ações rápidas", render: QuickActions },
  { id: "market-highlights", title: "Destaques do mercado", render: MarketHighlights },
];

const CATALOG_IDS = CATALOG.map((widget) => widget.id);

type Column = "left" | "center" | "right";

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

export function BentoGrid() {
  const order = useWidgetOrder(CATALOG_IDS);
  const setOrder = useLayoutStore((state) => state.setOrder);
  const hidden = useLayoutStore((state) => state.hidden);
  const setHidden = useLayoutStore((state) => state.setHidden);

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

  /**
   * Frações das colunas. Coluna sem nenhum card visivel vai a `0fr`: o
   * `grid-template-columns` interpola entre listas do mesmo tamanho, entao
   * ela encolhe com transicao em vez de sumir de uma vez.
   */
  const template = (["left", "center", "right"] as const)
    .map((column) => `${visibleIn(column) ? COLUMN_SPAN[column] : 0}fr`)
    .join(" ");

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
            style={{ "--bento-columns": template } as React.CSSProperties}
            className={cn(
              "gap-gutter grid grid-cols-1 sm:grid-cols-2",
              "lg:-m-[calc(var(--spacing-gutter)/2)] lg:min-h-[863px] lg:gap-0",
              "lg:grid-cols-[var(--bento-columns)]",
              "transition-[grid-template-columns] duration-[var(--duration-bento)] ease-[var(--ease-out-expressive)]",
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
                        inert={isHidden}
                        aria-hidden={isHidden || undefined}
                        style={{ flexGrow: isHidden ? 0 : position.weight }}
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
      </SortableContext>
    </DndContext>
  );
}
