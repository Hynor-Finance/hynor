import { MarketHighlights } from "@/components/widgets/MarketHighlights";
import { MarketSentiment } from "@/components/widgets/MarketSentiment";
import { PortfolioCard } from "@/components/widgets/PortfolioCard";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { TradingActivity } from "@/components/widgets/TradingActivity";
import { QuickActions } from "@/components/widgets/QuickActions";
import { RecentActivity } from "@/components/widgets/RecentActivity";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";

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
 * Etapa 2: placeholders. Cada um e substituido pelo widget real nas Etapas 5-8.
 */

type Slot = {
  id: string;
  title: string;
  note: string;
  /** Posicionamento a partir de `lg`. Abaixo disso o card apenas flui. */
  area: string;
  minHeight: string;
  /** Widget real. Ausente = ainda é placeholder. */
  render?: React.ComponentType<{ className?: string }>;
};

const LEFT_AND_CENTER: Slot[] = [
  {
    id: "sentiment",
    title: "Sentimento do mercado",
    note: "Gauge SVG · Etapa 6",
    area: "lg:col-start-1 lg:col-span-3 lg:row-start-1",
    minHeight: "lg:min-h-[328px]",
    render: MarketSentiment,
  },
  {
    id: "performance",
    title: "Performance da carteira",
    note: "Linha de 1,5px · Etapa 6",
    area: "lg:col-start-4 lg:col-span-4 lg:row-start-1",
    minHeight: "lg:min-h-[328px]",
    render: PortfolioPerformance,
  },
  {
    id: "protection",
    title: "Proteja seu patrimônio",
    note: "Gradiente + cadeado 3D · Etapa 8",
    area: "lg:col-start-1 lg:col-span-3 lg:row-start-2",
    minHeight: "lg:min-h-[268px]",
  },
  {
    id: "trading-activity",
    title: "Atividade de negociação",
    note: "Heatmap 7 × 30 · Etapa 7",
    area: "lg:col-start-4 lg:col-span-4 lg:row-start-2",
    minHeight: "lg:min-h-[268px]",
    render: TradingActivity,
  },
  {
    id: "quick-actions",
    title: "Ações rápidas",
    note: "4 tiles quadrados · Etapa 5",
    area: "lg:col-start-1 lg:col-span-3 lg:row-start-3",
    minHeight: "lg:min-h-[219px]",
    render: QuickActions,
  },
  {
    id: "market-highlights",
    title: "Destaques do mercado",
    note: "4 linhas com divisores · Etapa 5",
    area: "lg:col-start-4 lg:col-span-4 lg:row-start-3",
    minHeight: "lg:min-h-[219px]",
    render: MarketHighlights,
  },
];

function PlaceholderCard({
  title,
  note,
  className,
}: {
  title: string;
  note: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 font-medium">{title}</h2>
      <p className="text-13 text-text-muted mt-1">{note}</p>
    </Card>
  );
}

export function BentoGrid() {
  return (
    <div className="grid grid-cols-1 gap-gutter sm:grid-cols-2 lg:grid-cols-10">
      {/*
        `contents` abaixo de lg dissolve este wrapper, deixando os dois cards
        fluirem direto no grid. A partir de lg ele vira a coluna da direita.
      */}
      <div className="contents lg:col-start-8 lg:col-span-3 lg:row-start-1 lg:row-span-3 lg:flex lg:flex-col lg:gap-gutter">
        {/*
          A razao alvo e 526:299, medida no mockup — mas os valores de `grow`
          nao sao 526:302. Com `box-sizing: border-box`, `flex-basis: 0` ainda
          reserva padding + borda (50px por card), e so a sobra e distribuida
          pelo grow. 191:100 e o par que resolve para a razao final correta.

          Provisorio: nas Etapas 5 e 7 o conteudo real passa a ditar as alturas.
        */}
        <PortfolioCard className="min-h-[280px] lg:min-h-0 lg:basis-0 lg:[flex-grow:191]" />
        <RecentActivity className="min-h-[220px] lg:min-h-0 lg:basis-0 lg:[flex-grow:100]" />
      </div>

      {LEFT_AND_CENTER.map((item) =>
        item.render ? (
          <item.render
            key={item.id}
            className={cn("min-h-[200px]", item.area, item.minHeight)}
          />
        ) : (
          <PlaceholderCard
            key={item.id}
            title={item.title}
            note={item.note}
            className={cn("min-h-[200px]", item.area, item.minHeight)}
          />
        ),
      )}
    </div>
  );
}
