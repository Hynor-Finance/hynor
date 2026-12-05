import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { Glossary } from "@/components/widgets/Glossary";
import { RecommendedPortfolios } from "@/components/widgets/RecommendedPortfolios";

export const metadata: Metadata = {
  title: "Educação · Hynor",
  description: "Glossário dos termos do painel e modelos de distribuição por perfil.",
};

/**
 * Educacao.
 *
 * So o que e real: o glossario dos termos que o painel usa e os modelos de
 * distribuicao, que comparam a carteira com uma referencia e podem virar a
 * distribuicao-alvo. Os dois vivem em `src/content/`, versionados como
 * codigo. Guias e analises ficticios sairam na etapa 8.
 */
export default function EducationPage() {
  return (
    <Shell title="Educação" subtitle="Os termos do painel e referências para comparar sua carteira.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        {/*
          Altura fechada no glossário, e não mínima: deixá-lo crescer com os
          termos arrastaria o card vizinho. `self-start` mantém a altura dele
          independente da linha.
        */}
        <Glossary className="h-[640px] sm:col-span-2 lg:col-span-4 lg:self-start" />
        <RecommendedPortfolios className="sm:col-span-2 lg:col-span-6" />
      </div>
    </Shell>
  );
}
