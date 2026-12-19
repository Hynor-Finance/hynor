import type { Metadata } from "next";

import { ClosingsCard } from "@/components/finance/conferencia";
import { ReportsView } from "@/components/finance/reports";
import { Shell } from "@/components/layout/Shell";
import { MonthlyReportLink } from "@/components/relatorio/MonthlyReport";

export const metadata: Metadata = {
  title: "Relatórios · Hynor Finanças",
  description: "Indicadores do mês, evolução de receitas e despesas, categorias, patrimônio líquido e fechamentos por competência.",
};

export default function ReportsPage() {
  return (
    <Shell title="Relatórios" action={<MonthlyReportLink />}>
      <div className="gap-gutter flex flex-col">
        <ClosingsCard />
        <ReportsView />
      </div>
    </Shell>
  );
}
