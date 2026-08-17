import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { HEADER_ACTION } from "@/components/layout/Header";
import { Shell } from "@/components/layout/Shell";
import { AnalysisArticle } from "@/components/widgets/AnalysisPosts/AnalysisArticle";

export const metadata: Metadata = {
  title: "Análise · Madsen Capital",
  description: "Análise publicada pela equipe da Madsen Capital.",
};

/**
 * A postagem.
 *
 * O `slug` vem da rota e desce para o componente cliente, que busca pelo hook
 * — a pagina segue componente de servidor. Nao ha `generateStaticParams`: a
 * lista de analises muda por publicacao, e fixa-la no build obrigaria a
 * reconstruir o site a cada texto novo.
 */
export default async function AnalysisPage({ params }: PageProps<"/analises/[slug]">) {
  const { slug } = await params;

  return (
    <Shell
      title="Análise"
      subtitle="Publicada pela equipe da Madsen Capital."
      action={
        <Link href="/analises" className={HEADER_ACTION}>
          <span className="max-lg:sr-only">Voltar às análises</span>
          <ArrowLeft size={18} strokeWidth={2} aria-hidden />
        </Link>
      }
    >
      <AnalysisArticle slug={slug} />
    </Shell>
  );
}
