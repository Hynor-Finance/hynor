import { IssueQueueCard, MarginCard } from "@/components/finance/conferencia";
import { AlertsCard, BudgetsCard, CategoriesCard, Kpis, Onboarding, FlowHistoryCard, RecentCard, UpcomingCard } from "@/components/finance/home";
import { NewTransactionAction } from "@/components/finance/TransactionModal";
import { Shell } from "@/components/layout/Shell";
import { VinculoCard } from "@/components/vinculo/VinculoCard";

/**
 * Início: primeiro os números do mês e os cards de sempre; no fim (a pedido),
 * a margem com o dia crítico, as pendências da conferência e o aporte do mês. A margem é o
 * único "quanto sobra" da tela: o antigo "Livre para investir" contava a
 * mesma coisa por outro caminho e podia mostrar outro número.
 */
export default function DashboardPage() {
  return (
    <Shell action={<NewTransactionAction />}>
      <div className="gap-gutter flex flex-col">
        <Onboarding />
        <Kpis />
        <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
          <FlowHistoryCard className="sm:col-span-2 lg:col-span-6" />
          <UpcomingCard className="min-h-[300px] lg:col-span-4" />
          <CategoriesCard className="min-h-[300px] lg:col-span-3" />
          <BudgetsCard className="min-h-[300px] lg:col-span-3" />
          <AlertsCard className="sm:col-span-2 lg:col-span-4" />
          <RecentCard className="sm:col-span-2 lg:col-span-10" />
        </div>
        <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
          <MarginCard className="lg:col-span-4" />
          <IssueQueueCard className="lg:col-span-6" />
        </div>
        <VinculoCard />
      </div>
    </Shell>
  );
}
