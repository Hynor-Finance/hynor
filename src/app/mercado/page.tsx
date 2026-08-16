import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { MarketHighlights } from "@/components/widgets/MarketHighlights";
import { MarketMovers } from "@/components/widgets/MarketMovers";
import { MarketSentiment } from "@/components/widgets/MarketSentiment";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";

export const metadata: Metadata = {
  title: "Mercado · Madsen Capital",
  description: "Sentimento, índices e os ativos que mais se moveram hoje.",
};

/**
 * Mercado.
 *
 * Tres dos quatro widgets ja existiam — sentimento, destaques e performance.
 * Nao sao copias: sao os mesmos componentes, com os mesmos hooks e o mesmo
 * cache. Trocar o mock por API real muda as duas telas de uma vez.
 */
export default function MarketPage() {
  return (
    <Shell title="Mercado" subtitle="O que se moveu hoje, dentro e fora da sua carteira.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <MarketSentiment className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />
        <PortfolioPerformance className="min-h-[200px] sm:col-span-2 lg:col-span-7 lg:min-h-[328px]" />
        {/* Metade a metade na segunda linha: uma lista de cinco ativos
            esticada em dez colunas afasta o nome do preço até quebrar a
            leitura da linha. */}
        <MarketMovers className="min-h-[200px] lg:col-span-5 lg:min-h-[300px]" />
        <MarketHighlights className="min-h-[200px] lg:col-span-5 lg:min-h-[300px]" />
      </div>
    </Shell>
  );
}
