import { IssueQueueCard, MarginCard } from "@/components/finance/conferencia";
import { AlertsCard, BudgetsCard, CapacityCard, CategoriesCard, Kpis, Onboarding, FlowHistoryCard, RecentCard, UpcomingCard } from "@/components/finance/home";
import { NewTransactionAction } from "@/components/finance/TransactionModal";
import { Shell } from "@/components/layout/Shell";
import { VinculoCard } from "@/components/vinculo/VinculoCard";

/**
 * Início (REV05 p. 28): primeiro a margem, com o dia crítico e a data da
 * fonte, e até três pendências; depois os cards de sempre.
 */
export default function DashboardPage() {
  return (
    <Shell action={<NewTransactionAction />}>
      <div className="gap-gutter flex flex-col">
        <Onboarding />
        <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
          <MarginCard className="lg:col-span-4" />
          <IssueQueueCard className="lg:col-span-6" />
        </div>
        <VinculoCard />
        <Kpis />
        <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
          <CapacityCard className="sm:col-span-2 lg:col-span-4" />
          <FlowHistoryCard className="sm:col-span-2 lg:col-span-6" />
          <UpcomingCard className="min-h-[300px] lg:col-span-4" />
          <CategoriesCard className="min-h-[300px] lg:col-span-3" />
          <BudgetsCard className="min-h-[300px] sm:col-span-2 lg:col-span-3" />
          <RecentCard className="sm:col-span-2 lg:col-span-6" />
          <AlertsCard className="sm:col-span-2 lg:col-span-4" />
        </div>
      </div>
    </Shell>
  );
}
