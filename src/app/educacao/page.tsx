import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { AnalysisTools } from "@/components/widgets/AnalysisTools";
import { Glossary } from "@/components/widgets/Glossary";
import { LearningGuides } from "@/components/widgets/LearningGuides";
import { LearningTracks } from "@/components/widgets/LearningTracks";
import { RecommendedPortfolios } from "@/components/widgets/RecommendedPortfolios";

export const metadata: Metadata = {
  title: "Educação · Madsen Capital",
  description: "Guias, glossário, trilhas de estudo e carteiras recomendadas por perfil.",
};

/**
 * Educacao.
 *
 * Tres areas, na ordem em que se usa: **aprender** (guias, trilhas, glossario),
 * **analisar** (o mapa do que o produto oferece) e **decidir** (carteiras
 * recomendadas, comparadas com a sua).
 *
 * As carteiras recomendadas sao a unica parte que **age**: dao para aplicar
 * como distribuicao-alvo, e a carteira passa a medir a diferenca contra o
 * perfil escolhido. Sem isso, a secao seria um folheto.
 */
export default function EducationPage() {
  return (
    <Shell title="Educação" subtitle="Aprender, analisar e decidir — nesta ordem.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <LearningGuides className="sm:col-span-2 lg:col-span-10" />

        {/*
          Altura fixa nos dois, e não mínima: o glossário tem dezesseis termos e
          cresceria por mais de mil pixels, arrastando as trilhas ao lado para a
          mesma altura e espalhando quatro cards no vazio. Com a altura fechada,
          a lista rola dentro do próprio card.
        */}
        <LearningTracks className="sm:col-span-2 lg:col-span-6 lg:h-[480px]" />
        <Glossary className="h-[480px] sm:col-span-2 lg:col-span-4" />

        <RecommendedPortfolios className="sm:col-span-2 lg:col-span-6" />
        <AnalysisTools className="sm:col-span-2 lg:col-span-4 lg:self-start" />
      </div>
    </Shell>
  );
}
