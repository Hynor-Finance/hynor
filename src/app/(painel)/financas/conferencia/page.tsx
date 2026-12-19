import type { Metadata } from "next";

import { IssueList, LinksCard } from "@/components/finance/conferencia";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Conferência · Hynor Finanças",
  description: "Pendências da conferência, vínculos entre previsões e pagamentos, e o que desfazer.",
};

export default function ConferenciaPage() {
  return (
    <Shell title="Conferência">
      <div className="gap-gutter flex flex-col">
        <IssueList />
        <LinksCard />
      </div>
    </Shell>
  );
}
