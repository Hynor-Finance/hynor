import type { Metadata } from "next";
import { Suspense } from "react";

import { Shell } from "@/components/layout/Shell";
import { TerminalBoard } from "@/components/terminal/TerminalBoard";

export const metadata: Metadata = {
  title: "Terminal · Hynor",
  description:
    "Cotações, gráficos, altas e baixas, setores e agenda do mercado.",
};

/**
 * Terminal de mercado: um ativo em profundidade (gráfico, resumo, posição na
 * carteira) e o mercado em volta (lista de acompanhamento, altas e baixas,
 * screener, setores, agenda). O ativo aberto vive na URL (`?ativo=&classe=`),
 * por isso o `Suspense` em volta de quem lê `useSearchParams`.
 */
export default function TerminalPage() {
  return (
    <Shell title="Terminal">
      <Suspense>
        <TerminalBoard />
      </Suspense>
    </Shell>
  );
}
