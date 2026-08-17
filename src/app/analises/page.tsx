import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { HEADER_ACTION } from "@/components/layout/Header";
import { Shell } from "@/components/layout/Shell";
import { AnalysisPosts } from "@/components/widgets/AnalysisPosts";

export const metadata: Metadata = {
  title: "Análises · Madsen Capital",
  description: "Análises publicadas pela equipe, sobre ativos e sobre o cenário.",
};

/**
 * Todas as analises.
 *
 * Sem `limit`: a vitrine da Educacao mostra tres, aqui aparece tudo. Mesmo
 * componente, mesma consulta, mesmo cache — abrir esta pagina depois da
 * Educacao nao refaz a busca.
 */
export default function AnalysesPage() {
  return (
    <Shell
      title="Análises"
      subtitle="O que a equipe escreveu sobre ativos e sobre o cenário."
      action={
        <Link href="/educacao" className={HEADER_ACTION}>
          <span className="max-lg:sr-only">Voltar à educação</span>
          <ArrowLeft size={18} strokeWidth={2} aria-hidden />
        </Link>
      }
    >
      <AnalysisPosts />
    </Shell>
  );
}
