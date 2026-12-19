import type { Metadata } from "next";

import { BudgetsSection, DebtsSection, GoalsSection } from "@/components/finance/planning";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Planejamento · Hynor Finanças",
  description: "Orçamentos por categoria, metas, reserva de emergência e dívidas.",
};

export default function PlanningPage() {
  return (
    <Shell title="Planejamento">
      <div className="gap-gutter flex flex-col">
        <BudgetsSection />
        <div className="gap-gutter grid grid-cols-1 lg:grid-cols-2">
          <GoalsSection />
        </div>
        <DebtsSection />
      </div>
    </Shell>
  );
}
