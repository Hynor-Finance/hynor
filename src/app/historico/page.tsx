import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { HistorySummaryCard } from "@/components/widgets/HistorySummary";
import { AddEntryAction } from "@/components/widgets/PositionsTable/AddEntryAction";
import { TradingActivity } from "@/components/widgets/TradingActivity";
import { TransactionsTable } from "@/components/widgets/TransactionsTable";

export const metadata: Metadata = {
  title: "Histórico · Madsen Capital",
  description: "Todos os lançamentos registrados, do mais recente ao mais antigo.",
};

/**
 * Historico.
 *
 * A carteira mostra o **estado**; esta pagina mostra o **caminho**. Por isso o
 * heatmap de atividade vem junto: ele e a mesma historia contada por densidade,
 * e reaproveita-lo inteiro custa uma linha.
 */
export default function HistoryPage() {
  return (
    <Shell
      title="Histórico"
      subtitle="Cada compra e cada venda, na ordem em que aconteceram."
      /* A ação da rota é a que a tela pede: registrar mais um lançamento. */
      action={<AddEntryAction />}
    >
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <HistorySummaryCard className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />
        <TradingActivity className="min-h-[200px] sm:col-span-2 lg:col-span-7 lg:min-h-[328px]" />
        <TransactionsTable className="sm:col-span-2 lg:col-span-10" />
      </div>
    </Shell>
  );
}
