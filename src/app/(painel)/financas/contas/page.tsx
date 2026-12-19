import type { Metadata } from "next";

import { AccountsCard, CardsCard, CategoriesCard, OpenFinanceCard } from "@/components/finance/accounts";
import { NewTransactionAction } from "@/components/finance/TransactionModal";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Contas e cartões · Hynor Finanças",
  description: "Saldos por conta, cartões e faturas, categorias e regras.",
};

export default function AccountsPage() {
  return (
    <Shell title="Contas e cartões" action={<NewTransactionAction />}>
      <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
        <div className="lg:col-span-10">
          <AccountsCard />
        </div>
        <div className="lg:col-span-6">
          <CardsCard />
        </div>
        <div className="gap-gutter flex flex-col lg:col-span-4">
          <CategoriesCard />
          <OpenFinanceCard />
        </div>
      </div>
    </Shell>
  );
}
