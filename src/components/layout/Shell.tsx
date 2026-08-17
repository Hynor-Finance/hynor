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
 * Casca de toda rota: header e conteudo.
 *
 * A dock **nao** entra aqui: ela vive no layout raiz, para sobreviver a troca
 * de pagina e deixar o circulo indicador deslizar entre um item e outro.
 *
 * Fica num componente e nao no `layout.tsx` porque o titulo do header muda por
 * pagina — no painel e a saudacao, nas demais e o nome da secao. Um layout do
 * App Router nao tem como saber qual das duas renderizar.
 *
 * **O header nao mora no container de 1440px, o conteudo sim.** Marca e acoes
 * vao para os cantos da janela; o bento continua centralizado e limitado. Numa
 * tela de 1920 o header preso ao container deixava 240px de vazio de cada
 * lado, com a logo flutuando longe da borda.
 *
 * O padding lateral e o mesmo `px-6` do container, e nao um valor menor: assim
 * a 1440px — a largura de referencia — a logo alinha exatamente com a borda do
 * primeiro card, e acima disso ela caminha para o canto junto com a janela.
 */
export function Shell({ title, subtitle, action, children }: ShellProps) {
  return (
    <div>
      <Header className="px-6 py-7" title={title} subtitle={subtitle} action={action} />

      {/* pb generoso: a dock flutua sobre o conteudo. */}
      <main className="max-w-shell mx-auto px-6 pb-36">{children}</main>
    </div>
  );
}
