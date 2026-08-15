import { Dock } from "@/components/layout/Dock";
import { Header } from "@/components/layout/Header";

type ShellProps = {
  /** Linha de 24px do topo. Padrão: a saudação do painel. */
  title?: React.ReactNode;
  /** Linha de contexto, 13px, logo abaixo do título. */
  subtitle?: string;
  /** Pill de ação do header, específica de cada rota. */
  action?: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Casca de toda rota: container de 1440px, header, conteudo e dock.
 *
 * Fica num componente e nao no `layout.tsx` porque o titulo do header muda por
 * pagina — no painel e a saudacao, nas demais e o nome da secao. Um layout do
 * App Router nao tem como saber qual das duas renderizar.
 */
export function Shell({ title, subtitle, action, children }: ShellProps) {
  return (
    <div className="max-w-shell mx-auto px-6">
      <Header className="py-9" title={title} subtitle={subtitle} action={action} />
      {/* pb generoso: a dock flutua sobre o conteudo. */}
      <main className="pb-36">{children}</main>
      <Dock />
    </div>
  );
}
