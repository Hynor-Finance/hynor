import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { FirstSteps } from "@/components/widgets/FirstSteps";

export const metadata: Metadata = {
  title: "Primeiros passos · Hynor",
  description: "O que fazer primeiro: proteger a conta, trazer a carteira e definir metas.",
};

/**
 * Primeiros passos.
 *
 * Fora do dock: chega-se pela paleta de comandos. Cada passo diz se já
 * foi feito, lendo o estado real da conta — não um "concluído" marcado à mão.
 */
export default function FirstStepsPage() {
  return (
    <Shell title="Primeiros passos">
      <FirstSteps />
    </Shell>
  );
}
