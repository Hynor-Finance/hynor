import type { Metadata } from "next";

import { AgendaView } from "@/components/finance/agenda";
import { NewTransactionAction } from "@/components/finance/TransactionModal";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Agenda · Hynor Finanças",
  description: "Contas a pagar e a receber, faturas, parcelas, recorrências e assinaturas.",
};

export default function AgendaPage() {
  return (
    <Shell title="Agenda" action={<NewTransactionAction />}>
      <AgendaView />
    </Shell>
  );
}
