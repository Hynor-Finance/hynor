import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { DividendsChart } from "@/components/widgets/DividendsChart";
import { IncomeTax } from "@/components/widgets/IncomeTax";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { ReportsList } from "@/components/widgets/ReportsList";

export const metadata: Metadata = {
  title: "Relatórios · Hynor",
  description: "Proventos, rentabilidade, imposto de renda e os documentos para baixar.",
};

/**
 * Relatorios.
 *
 * Quanto rendeu em provento e em preco, quanto imposto isso gera, e o que da
 * para levar embora em arquivo.
 */
export default function ReportsPage() {
  return (
    <Shell title="Relatórios" subtitle="O que a carteira rendeu, mês a mês, e o que dá para baixar.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <DividendsChart className="min-h-[280px] sm:col-span-2 lg:col-span-6 lg:min-h-[328px]" />
        <PortfolioPerformance className="min-h-[200px] sm:col-span-2 lg:col-span-4 lg:min-h-[328px]" />
        <IncomeTax className="sm:col-span-2 lg:col-span-10" />
        <ReportsList className="min-h-[200px] sm:col-span-2 lg:col-span-10 lg:min-h-[300px]" />
      </div>
    </Shell>
  );
}
