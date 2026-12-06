import { Dock } from "@/components/layout/Dock";
import { LayoutSync } from "@/components/layout/LayoutSync";
import { PlanSync } from "@/components/layout/PlanSync";
import { SessionWatch } from "@/components/layout/SessionWatch";

/**
 * Casca das rotas logadas.
 *
 * A dock mora aqui, e nao na casca de cada pagina: renderizada por rota, ela
 * desmontava e remontava a cada navegacao, e o circulo indicador aparecia
 * direto na posicao nova em vez de deslizar ate ela. No layout do grupo ela
 * sobrevive a troca de pagina — e fica fora das telas de acesso, onde nao ha
 * para onde navegar.
 */
export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SessionWatch />
      <PlanSync />
      <LayoutSync />
      {children}
      <Dock />
    </>
  );
}
