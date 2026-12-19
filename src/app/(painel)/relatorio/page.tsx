import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { AssistantCard, MonthlyReportCard } from "@/components/relatorio/MonthlyReport";

export const metadata: Metadata = {
  title: "Relatório do mês · Hynor",
  description: "O que a Hynor conferiu no mês: fontes, números, trabalho feito e a próxima ação.",
};

/**
 * Relatório do mês (REV05 p. 27), dos dois produtos juntos, e o assistente
 * que explica esses mesmos números (F6).
 */
export default function MonthlyReportPage() {
  return (
    <Shell title="Relatório do mês">
      <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
        <div className="lg:col-span-6">
          <MonthlyReportCard />
        </div>
        <div className="lg:col-span-4">
          <AssistantCard />
        </div>
      </div>
    </Shell>
  );
}
