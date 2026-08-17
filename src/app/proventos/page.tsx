import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { DividendsBoard } from "@/components/widgets/DividendsBoard";

export const metadata: Metadata = {
  title: "Proventos · Madsen Capital",
  description: "Dividendos, JCP e rendimentos da carteira, com datas e evolução.",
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
    <Shell title="Proventos" subtitle="O que a carteira paga, quando paga e de onde vem.">
      <DividendsBoard />
    </Shell>
  );
}
