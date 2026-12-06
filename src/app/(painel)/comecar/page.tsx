import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { FirstSteps } from "@/components/widgets/FirstSteps";

export const metadata: Metadata = {
  title: "Primeiros passos · Hynor",
  description: "O que fazer depois de instalar: proteger a conta, trazer a carteira e definir metas.",
};

/**
 * Primeiros passos.
 *
 * A primeira tela depois do Configurar. Fora do dock: só se chega por aqui
 * logo depois da instalação, ou pela paleta de comandos. Cada passo diz se já
 * foi feito, lendo o estado real da conta — não um "concluído" marcado à mão.
 */
export default function FirstStepsPage() {
  return (
    <Shell title="Primeiros passos" subtitle="Três coisas e o painel está pronto para usar.">
      <FirstSteps />
    </Shell>
  );
}
