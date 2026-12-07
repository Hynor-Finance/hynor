import type { Metadata } from "next";
import { Suspense } from "react";

import { Shell } from "@/components/layout/Shell";
import { AssetsBrowser } from "@/components/terminal/AssetsBrowser";

export const metadata: Metadata = {
  title: "Ativos · Terminal · Hynor",
  description:
    "Todos os ativos de cada classe, com cotação, variações e filtros.",
};

/** Lista completa de uma aba do terminal (`?aba=acoes`); clicar num ativo abre a página dele. */
export default function AssetsPage() {
  return (
    <Shell title="Ativos">
      <Suspense>
        <AssetsBrowser />
      </Suspense>
    </Shell>
  );
}
