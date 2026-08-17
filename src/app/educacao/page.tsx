import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { AnalysisPosts } from "@/components/widgets/AnalysisPosts";
import { Glossary } from "@/components/widgets/Glossary";
import { LearningGuides } from "@/components/widgets/LearningGuides";
import { RecommendedPortfolios } from "@/components/widgets/RecommendedPortfolios";

export const metadata: Metadata = {
  title: "Educação · Madsen Capital",
  description: "Guias, glossário, trilhas de estudo e carteiras recomendadas por perfil.",
};

/**
 * Educacao.
 *
 * Tres areas, na ordem em que se usa: **aprender** (guias e glossario),
 * **decidir** (carteiras recomendadas, comparadas com a sua) e **ler a analise
 * da equipe** — conteudo editorial assinado, com pagina propria por texto.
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
          Altura fechada no glossário, e não mínima: são dezesseis termos, e
          deixá-lo crescer arrastaria o card vizinho para mais de mil pixels.
          `self-start` mantém a altura dele independente da linha.
        */}
        <Glossary className="h-[520px] sm:col-span-2 lg:col-span-4 lg:self-start" />
        <RecommendedPortfolios className="sm:col-span-2 lg:col-span-6" />

        {/* Três na vitrine; a lista inteira vive em `/analises`. */}
        <AnalysisPosts limit={3} className="sm:col-span-2 lg:col-span-10" />
      </div>
    </Shell>
  );
}
