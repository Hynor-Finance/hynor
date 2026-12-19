import type { Metadata } from "next";

import { ImportAction } from "@/components/finance/ImportModal";
import { ImportsCard, TransactionsTable } from "@/components/finance/transactions";
import { NewTransactionAction } from "@/components/finance/TransactionModal";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Lançamentos · Hynor Finanças",
  description: "Receitas, despesas, transferências, aportes e importação de extratos.",
};

export default function TransactionsPage() {
  return (
    <Shell
      title="Lançamentos"
      action={
        <div className="flex items-center gap-2">
          <ImportAction />
          <NewTransactionAction />
        </div>
      }
    >
      <div className="gap-gutter flex flex-col">
        <TransactionsTable />
        <ImportsCard />
      </div>
    </Shell>
  );
}
