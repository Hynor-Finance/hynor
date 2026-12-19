import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { InvestConferenceCard, InvestIssuesCard, StatementCard } from "@/components/investimentos/conferencia";
import { VinculoCard } from "@/components/vinculo/VinculoCard";
import { DividendsBoard } from "@/components/widgets/DividendsBoard";

export const metadata: Metadata = {
  title: "Proventos · Hynor",
  description: "Dividendos, JCP e rendimentos da carteira: previstos, conferidos no extrato e o que falta conferir.",
};

/**
 * Proventos.
 *
 * Quatro perguntas, uma por card: **quanto** rendeu em doze meses, **como**
 * evoluiu mes a mes, **quando** cai o proximo e **de onde** vem. Clicar num mes
 * do grafico filtra a agenda por ele.
 *
 * Tudo sai de um hook so, `useDividends` — resumo, serie mensal, agenda e
 * consolidado por ativo vem no mesmo payload. Sao leituras diferentes do mesmo
 * fato, e quebrar em quatro buscas so multiplicaria a latencia.
 */
export default function DividendsPage() {
  return (
    <Shell title="Proventos">
      <div className="gap-gutter flex flex-col">
        <div className="gap-gutter grid grid-cols-1 lg:grid-cols-10">
          <InvestConferenceCard className="lg:col-span-4" limit={0} />
          <StatementCard className="lg:col-span-6" />
        </div>
        <VinculoCard showIssues={false} />
        <DividendsBoard />
        <InvestIssuesCard />
      </div>
    </Shell>
  );
}
