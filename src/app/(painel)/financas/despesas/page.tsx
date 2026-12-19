import type { Metadata } from "next";

import { FlowActions, FlowView } from "@/components/finance/flows";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Despesas · Hynor Finanças",
  description:
    "Despesas do mês, despesas fixas como aluguel e energia, e para onde foi o dinheiro.",
};

export default function ExpensesPage() {
  return (
    <Shell title="Despesas" action={<FlowActions />}>
      <FlowView kind="expense" />
    </Shell>
  );
}
