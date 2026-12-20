import { CommandPalette } from "@/components/layout/CommandPalette";
import { Logo } from "@/components/layout/Logo";
import { ProductNotifications } from "@/components/layout/ProductNotifications";
import { PrivacyToggle } from "@/components/layout/PrivacyToggle";
import { ProductSwitch } from "@/components/layout/ProductSwitch";
import { cn } from "@/lib/cn";

/**
 * Pill do header. Mesma altura dos botões circulares, e **o ícone vem depois
 * do texto** — ao contrário do "+ Aportar" dentro dos cards.
 *
 * O rótulo colapsa para só o ícone abaixo de 1024px, onde a faixa do header
 * não comporta texto ao lado de quatro ícones.
 */
export const HEADER_ACTION =
  "text-14 border-border bg-surface hover:border-focus flex h-11 items-center gap-2 rounded-full border px-5 font-medium press hover:text-text max-lg:size-11 max-lg:justify-center max-lg:px-0";

export const ICON_BUTTON =
  "press grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-text-muted hover:border-focus hover:text-text";

type HeaderProps = {
  className?: string;
  /** Nome da seção, só para leitor de tela: o topo não mostra título. */
  title?: string;
  /**
   * Botão pill à esquerda dos ícones circulares. Padrão: nenhum.
   *
   * "Adicionar widget" só faz sentido onde há bento para montar, ou seja, no
   * painel — nas outras rotas o mesmo lugar recebe a ação daquela seção.
   */
  action?: React.ReactNode;
};

export function Header({
  className,
  title = "Início",
  action,
}: HeaderProps) {
  return (
    // Abaixo de 640px a saudacao quebra para uma segunda linha de largura
    // total (`order-last`), deixando logo e acoes dividirem a primeira.
    //
    // A partir de xl vira grade de três colunas, com a do meio vazia e da
    // largura do menu: o menu mora no layout (para animar entre rotas) e se
    // centraliza sobre ela. Colunas laterais iguais mantêm o meio no centro.
    <header
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-4 sm:gap-x-6 xl:grid xl:grid-cols-[1fr_var(--nav-reserve)_1fr]",
        className,
      )}
    >
      {/* `contents` abaixo de xl: logo e título continuam filhos diretos do flex. */}
      <div className="contents xl:flex xl:min-w-0 xl:items-center xl:gap-x-6">
      {/*
        A marca fica no canto da janela, mas o titulo alinha com o container do
        conteudo. A largura minima deste bloco e a distancia que falta para
        chegar la: com `C` de largura util do header, o container comeca em
        `C/2 − 720` a partir daqui (720 = metade dos 1440 do container). Acima
        de 1440 o valor e positivo e empurra o titulo ate a borda do primeiro
        card; em 1440 ou menos e negativo, o `max()` zera, e o titulo volta a
        vir logo depois da marca.

        `50%` e nao `50vw` de proposito: `vw` inclui a barra de rolagem e o
        container nao, o que desalinharia por meia largura de barra no Windows.
      */}
      <div className="flex shrink-0 items-center lg:min-w-[max(0px,calc(50%-(var(--container-shell)/2)))] xl:min-w-[max(0px,calc(100%+var(--nav-reserve)/2+1.5rem-(var(--container-shell)/2)))]">
        <Logo className="hidden h-8 w-auto shrink-0 sm:block" />
        {/* So um dos dois fica no fluxo: `display:none` tambem o remove da
            arvore de acessibilidade, entao nao ha rotulo duplicado. */}
        <Logo variant="symbol" className="h-9 w-auto shrink-0 sm:hidden" />
        <ProductSwitch className="ms-2 shrink-0 sm:ms-5" />
      </div>

      {/*
        `ps-16` a partir de lg: o titulo caminha 64px para dentro da coluna do
        conteudo — o passo que separa "colado no primeiro card" de "andando para
        o centro". Fica no padding, e nao na largura minima da marca, para valer
        em qualquer largura de janela, e nao so acima de 1440.
      */}
      <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto lg:ps-16">
        {/* Sem título visível em nenhuma rota (a pedido): o h1 fica para
            leitor de tela, e a coluna continua ocupando o espaço. */}
        <h1 className="sr-only">{title}</h1>
      </div>
      </div>

      <div aria-hidden className="hidden xl:block" />

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0 sm:gap-3 xl:justify-self-end">
        {action}

        <ProductNotifications className={ICON_BUTTON} />

        <CommandPalette className={ICON_BUTTON} />

        <PrivacyToggle className={ICON_BUTTON} />
      </div>
    </header>
  );
}
