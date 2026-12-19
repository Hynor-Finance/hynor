import type { Metadata } from "next";

import { CashflowView } from "@/components/finance/cashflow";
import { NewTransactionAction } from "@/components/finance/TransactionModal";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Fluxo de caixa · Hynor Finanças",
  description: "Saldo previsto dia a dia, quanto sobra para investir e simulações sem alterar seus registros.",
};

export default function CashflowPage() {
  return (
    <Shell title="Fluxo de caixa" action={<NewTransactionAction />}>
      <CashflowView />
    </Shell>
  );
}
