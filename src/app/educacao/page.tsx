import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { ArticlesList } from "@/components/widgets/ArticlesList";
import { LearningTracks } from "@/components/widgets/LearningTracks";
import { MarketSentiment } from "@/components/widgets/MarketSentiment";

export const metadata: Metadata = {
  title: "Educação · Madsen Capital",
  description: "Trilhas de estudo e artigos para entender o que você investe.",
};

/**
 * Educacao.
 *
 * Unica pagina do produto sem nenhum valor monetario — e por isso sem um
 * `data-sensitive` sequer. O gauge de sentimento entra porque e o gancho: e o
 * indicador que mais gera a pergunta "por que isso subiu?".
 */
export default function EducationPage() {
  return (
    <Shell title="Educação" subtitle="Trilhas e leituras para decidir com mais critério.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <LearningTracks className="sm:col-span-2 lg:col-span-7" />
        <div className="gap-gutter flex flex-col sm:col-span-2 lg:col-span-3">
          <MarketSentiment className="min-h-[200px] lg:min-h-[328px]" />
          <ArticlesList className="min-h-[200px] flex-1" />
        </div>
      </div>
    </Shell>
  );
}
