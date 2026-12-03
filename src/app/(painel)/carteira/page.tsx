import { SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { HEADER_ACTION } from "@/components/layout/Header";
import { Shell } from "@/components/layout/Shell";
import { AllocationBreakdown } from "@/components/widgets/AllocationBreakdown";
import { BenchmarkComparison } from "@/components/widgets/BenchmarkComparison";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { PositionsTable } from "@/components/widgets/PositionsTable";
import { WalletSummary } from "@/components/widgets/WalletSummary";

export const metadata: Metadata = {
  title: "Carteira · Hynor",
  description: "Suas posições, custo e resultado não realizado.",
};

/**
 * Carteira.
 *
 * Mesmo grid de dez colunas do painel e o mesmo ritmo 3 / 4 / 3 na primeira
 * linha, para que a troca de pagina nao pareca troca de produto. A segunda
 * linha e uma faixa unica: tabela de sete colunas nao cabe em tres decimos de
 * tela sem virar rolagem horizontal permanente.
 *
 * **Nao e arrastavel, ao contrario do painel.** O bento do painel e a
 * superficie que o usuario monta; aqui a ordem e a leitura — resumo, evolucao,
 * composicao, extrato — e embaralhar isso so tiraria sentido. Tambem evita um
 * segundo array de ordem no `layout-store`, que precisaria de chave propria e
 * de reconciliacao separada.
 */
export default function WalletPage() {
  return (
    <Shell
      title="Carteira"
      subtitle="Suas posições, quanto custaram e quanto renderam."
      action={
        /*
          No lugar de "Adicionar widget", que só existe no painel. Leva à
          distribuição-alvo, de onde sai a coluna "Ideal" da tabela abaixo.
        */
        <Link href="/carteira/distribuicao" className={HEADER_ACTION}>
          <span className="max-lg:sr-only">Configurar carteira</span>
          <SlidersHorizontal size={18} strokeWidth={2} aria-hidden />
        </Link>
      }
    >
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <WalletSummary className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />
        <PortfolioPerformance className="min-h-[200px] lg:col-span-4 lg:min-h-[328px]" />
        <AllocationBreakdown className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />
        <BenchmarkComparison className="sm:col-span-2 lg:col-span-10" />
        <PositionsTable className="sm:col-span-2 lg:col-span-10" />
      </div>
    </Shell>
  );
}
