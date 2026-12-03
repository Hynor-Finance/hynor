import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { HistorySummaryCard } from "@/components/widgets/HistorySummary";
import { ImportAction } from "@/components/widgets/ImportTrades";
import { AddEntryAction } from "@/components/widgets/PositionsTable/AddEntryAction";
import { TradingActivity } from "@/components/widgets/TradingActivity";
import { TransactionsTable } from "@/components/widgets/TransactionsTable";

export const metadata: Metadata = {
  title: "Histórico · Hynor",
  description: "Todos os lançamentos registrados, do mais recente ao mais antigo.",
};

/**
 * Historico.
 *
 * A carteira mostra o **estado**; esta pagina mostra o **caminho**. Por isso o
 * heatmap de atividade vem junto: ele e a mesma historia contada por densidade,
 * e reaproveita-lo inteiro custa uma linha.
 */
export default async function HistoryPage({ searchParams }: PageProps<"/historico">) {
  /** `?ativo=PETR4` chega do menu de opções da carteira: abre já filtrado. */
  const raw = (await searchParams).ativo;
  const symbol = typeof raw === "string" && raw.trim() ? raw.trim().toUpperCase() : undefined;

  return (
    <Shell
      title="Histórico"
      subtitle="Cada compra, venda e desdobramento, na ordem em que aconteceram."
      /* As ações da rota são as que a tela pede: registrar mais, um a um ou de uma vez. */
      action={
        <div className="flex items-center gap-2">
          <ImportAction />
          <AddEntryAction />
        </div>
      }
    >
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <HistorySummaryCard className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />
        <TradingActivity className="min-h-[200px] sm:col-span-2 lg:col-span-7 lg:min-h-[328px]" />
        <TransactionsTable symbol={symbol} className="sm:col-span-2 lg:col-span-10" />
      </div>
    </Shell>
  );
}
