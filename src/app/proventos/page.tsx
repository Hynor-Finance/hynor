import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { DividendsAgenda } from "@/components/widgets/DividendsAgenda";
import { DividendsByAsset } from "@/components/widgets/DividendsByAsset";
import { DividendsChart } from "@/components/widgets/DividendsChart";
import { DividendsSummary } from "@/components/widgets/DividendsSummary";

export const metadata: Metadata = {
  title: "Proventos · Madsen Capital",
  description: "Dividendos, JCP e rendimentos da carteira, com datas e evolução.",
};

/**
 * Proventos.
 *
 * Quatro perguntas, uma por card: **quanto** rendeu em doze meses, **como**
 * evoluiu mes a mes, **quando** cai o proximo e **de onde** vem.
 *
 * Tudo sai de um hook so, `useDividends` — resumo, serie mensal, agenda e
 * consolidado por ativo vem no mesmo payload. Sao leituras diferentes do mesmo
 * fato, e quebrar em quatro buscas so multiplicaria a latencia.
 */
export default function DividendsPage() {
  return (
    <Shell title="Proventos" subtitle="O que a carteira paga, quando paga e de onde vem.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <DividendsSummary className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />
        <DividendsChart
          showTotals={false}
          className="min-h-[280px] sm:col-span-2 lg:col-span-7 lg:min-h-[328px]"
        />
        <DividendsAgenda className="sm:col-span-2 lg:col-span-6" />
        {/* `self-start`: a lista tem altura própria e não acompanha a agenda. */}
        <DividendsByAsset className="min-h-[280px] sm:col-span-2 lg:col-span-4 lg:self-start" />
      </div>
    </Shell>
  );
}
