"use client";

import { useState } from "react";

import { DividendsAgenda } from "@/components/widgets/DividendsAgenda";
import { DividendsByAsset } from "@/components/widgets/DividendsByAsset";
import { DividendsChart } from "@/components/widgets/DividendsChart";
import { DividendsSummary } from "@/components/widgets/DividendsSummary";

/**
 * Os quatro cards de proventos, com o mes escolhido como estado comum.
 *
 * Clicar numa barra do grafico filtra a agenda pelo mes de **credito** — a
 * mesma data que forma a barra, para a lista somar exatamente aquela altura.
 *
 * O estado mora aqui, e nao numa store: e efemero, nao interessa a outra rota e
 * nao sobrevive a recarga de proposito. Este componente existe so para segurar
 * essas duas linhas de estado, o que mantem a pagina em si um componente de
 * servidor.
 */
export function DividendsBoard() {
  const [month, setMonth] = useState<string | null>(null);

  return (
    <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
      <DividendsSummary className="min-h-[200px] lg:col-span-3 lg:min-h-[328px]" />

      <DividendsChart
        showTotals={false}
        selectedMonth={month}
        onSelectMonth={setMonth}
        className="min-h-[280px] sm:col-span-2 lg:col-span-7 lg:min-h-[328px]"
      />

      <DividendsAgenda
        selectedMonth={month}
        onClearMonth={() => setMonth(null)}
        className="sm:col-span-2 lg:col-span-6"
      />

      {/* `self-start`: a lista tem altura própria e não acompanha a agenda. */}
      <DividendsByAsset className="min-h-[280px] sm:col-span-2 lg:col-span-4 lg:self-start" />
    </div>
  );
}
