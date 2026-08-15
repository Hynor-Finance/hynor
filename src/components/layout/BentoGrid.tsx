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
 * As colunas esquerda e central compartilham as mesmas tres linhas, entao seus
 * cards alinham horizontalmente. A coluna da direita e independente: divide a
 * altura total entre portfolio e atividades numa razao propria, exatamente
 * como no mockup.
 *
 * **Slots e widgets sao listas separadas.** `SLOTS` e a geometria fixa das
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
const CATALOG: WidgetEntry[] = [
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

type Slot = {
  /**
   * `right` = dentro da coluna flex independente; `main` = posicionado por
   * `col-start` / `row-start` no grid de dez colunas.
   */
  region: "right" | "main";
  className: string;
};

/**
 * As oito posicoes, **na ordem do DOM**.
 *
 * A coluna da direita vem primeiro porque abaixo de `lg` o wrapper vira
 * `display: contents` e a ordem do DOM passa a ser a ordem visual: no celular
 * o patrimonio total abre a tela, como deve.
 *
 * A razao alvo da coluna direita e 526:299, medida no mockup, e agora os
 * valores de `grow` sao essa razao literal. Ate a Etapa 8 eram 191:100: o
 * item flex era o proprio card, e com `box-sizing: border-box` um
 * `flex-basis: 0` ainda reserva padding + borda (50px por card), sobrando so
 * o resto para o grow repartir. O slot nao tem padding nenhum, entao a
 * distorcao desapareceu junto — quem trocar 526:299 de volta por 191:100
 * ganha 545:286.
 */
const SLOTS: Slot[] = [
  { region: "right", className: "min-h-[280px] lg:min-h-0 lg:basis-0 lg:[flex-grow:526]" },
  { region: "right", className: "min-h-[220px] lg:min-h-0 lg:basis-0 lg:[flex-grow:299]" },
  {
    region: "main",
    className: "min-h-[200px] lg:col-start-1 lg:col-span-3 lg:row-start-1 lg:min-h-[328px]",
  },
  {
    region: "main",
    className: "min-h-[200px] lg:col-start-4 lg:col-span-4 lg:row-start-1 lg:min-h-[328px]",
  },
  {
    region: "main",
    className: "min-h-[200px] lg:col-start-1 lg:col-span-3 lg:row-start-2 lg:min-h-[268px]",
  },
  {
    region: "main",
    className: "min-h-[200px] lg:col-start-4 lg:col-span-4 lg:row-start-2 lg:min-h-[268px]",
  },
  {
    region: "main",
    className: "min-h-[200px] lg:col-start-1 lg:col-span-3 lg:row-start-3 lg:min-h-[219px]",
  },
  {
    region: "main",
    className: "min-h-[200px] lg:col-start-4 lg:col-span-4 lg:row-start-3 lg:min-h-[219px]",
  },
];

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

  function renderSlot(index: number) {
    const slot = SLOTS[index];
    const widget = CATALOG.find((entry) => entry.id === order[index]);
    if (!slot || !widget) return null;

    return (
      <SortableSlot key={widget.id} id={widget.id} title={widget.title} className={slot.className}>
        {widget.render ? (
          <widget.render className="h-full w-full" />
        ) : (
          <PlaceholderCard title={widget.title} note={widget.note} className="h-full w-full" />
        )}
      </SortableSlot>
    );
  }

  const rightSlots = SLOTS.flatMap((slot, index) => (slot.region === "right" ? [index] : []));
  const mainSlots = SLOTS.flatMap((slot, index) => (slot.region === "main" ? [index] : []));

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
        <div className="grid grid-cols-1 gap-gutter sm:grid-cols-2 lg:grid-cols-10">
          {/*
            `contents` abaixo de lg dissolve este wrapper, deixando os dois
            cards fluirem direto no grid. A partir de lg ele vira a coluna da
            direita.
          */}
          <div className="contents lg:col-start-8 lg:col-span-3 lg:row-start-1 lg:row-span-3 lg:flex lg:flex-col lg:gap-gutter">
            {rightSlots.map(renderSlot)}
          </div>

          {mainSlots.map(renderSlot)}
        </div>
      </SortableContext>
    </DndContext>
  );
}
