import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { DividendsChart } from "@/components/widgets/DividendsChart";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { ReportsList } from "@/components/widgets/ReportsList";

export const metadata: Metadata = {
  title: "Relatórios · Madsen Capital",
  description: "Proventos, rentabilidade e os documentos para baixar.",
};

/**
 * Relatorios.
 *
 * Duas leituras e uma acao: quanto rendeu em provento, quanto rendeu em preco,
 * e o que da para levar embora em arquivo.
 */
export default function ReportsPage() {
  return (
    <Shell title="Relatórios" subtitle="O que a carteira rendeu, mês a mês, e o que dá para baixar.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <DividendsChart className="min-h-[280px] sm:col-span-2 lg:col-span-6 lg:min-h-[328px]" />
        <PortfolioPerformance className="min-h-[200px] sm:col-span-2 lg:col-span-4 lg:min-h-[328px]" />
        <ReportsList className="min-h-[200px] sm:col-span-2 lg:col-span-10 lg:min-h-[300px]" />
      </div>
    </Shell>
  );
}
