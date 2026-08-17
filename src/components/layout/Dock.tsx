"use client";

import {
  CircleUser,
  Clock,
  GraduationCap,
  LayoutGrid,
  HandCoins,
  PieChart,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";

import { cn } from "@/lib/cn";

type DockItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Escondido abaixo de 640px — migra para o menu de perfil. */
  compactHidden?: boolean;
};

/**
 * Os sete itens, na ordem do desenho. O Inicio fica no meio: nao ha icone de
 * casa: os quatro quadrados da posicao central sao a rota `/`.
 */
const ITEMS: DockItem[] = [
  { label: "Educação", href: "/educacao", icon: GraduationCap },
  { label: "Carteira", href: "/carteira", icon: PieChart },
  { label: "Histórico", href: "/historico", icon: Clock, compactHidden: true },
  { label: "Início", href: "/", icon: LayoutGrid },
  { label: "Proventos", href: "/proventos", icon: HandCoins },
  { label: "Relatórios", href: "/relatorios", icon: Zap, compactHidden: true },
  { label: "Perfil", href: "/perfil", icon: CircleUser },
];

/**
 * Qual item a rota atual acende.
 *
 * `startsWith` para as rotas internas — `/carteira/distribuicao` mantem
 * Carteira acesa, porque e onde o usuario esta. `/` so casa exato, senao
 * acenderia em tudo.
 */
function activeIndex(pathname: string): number {
  const index = ITEMS.findIndex(
    (item) => item.href !== "/" && (pathname === item.href || pathname.startsWith(`${item.href}/`)),
  );

  if (index >= 0) return index;
  return pathname === "/" ? ITEMS.findIndex((item) => item.href === "/") : -1;
}

function DockLink({ item, active }: { item: DockItem; active: boolean }) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      className={cn(
        // Slot largo: no mockup o pitch entre icones e ~126px, nao o tamanho
        // do glifo. Abaixo de lg encolhe para caber em tela de telefone.
        //
        // `relative` e `z-10` porque o circulo indicador passa por baixo: o
        // glifo tem de continuar legivel quando ele chega.
        "relative z-10 grid h-14 w-16 place-items-center rounded-full transition-colors lg:w-[126px]",
        item.compactHidden && "max-sm:hidden",
        active ? "text-text" : "text-text-muted hover:text-text",
      )}
    >
      <Icon size={24} strokeWidth={1.75} aria-hidden />
    </Link>
  );
}

/**
 * Navegacao principal. O produto abandona a sidebar: tudo vive nesta dock
 * flutuante, ancorada 24px acima do rodape e centralizada.
 *
 * **O circulo viaja.** Ele era o botao central fixo; agora e o indicador de
 * rota, e desliza ate o item aceso. Em `/` para no meio, exatamente onde o
 * mockup o desenha — o estado padrao continua idêntico, e a viagem so aparece
 * quando se navega.
 *
 * A bolinha de 4px que marcava o item ativo saiu: com o circulo chegando ate
 * ele, eram dois indicadores dizendo a mesma coisa.
 */
export function Dock() {
  const pathname = usePathname();
  const index = activeIndex(pathname);

  const active = index >= 0 ? ITEMS[index] : null;

  /**
   * Posicao do circulo, em indice de slot — e nao em pixels medidos.
   *
   * Medir com `ref` obrigaria a guardar o resultado em estado dentro de um
   * efeito, o que dispara render em cascata a cada navegacao. Aqui o indice
   * viaja como variavel CSS e o `calc` faz a conta com a largura do slot de
   * cada breakpoint: `indice x slot + (slot − circulo) / 2`.
   *
   * Abaixo de 640px dois itens somem, entao o indice visual e outro: e o que
   * `--dock-i-compact` carrega.
   */
  const compactIndex =
    index < 0 ? 0 : ITEMS.slice(0, index).filter((item) => !item.compactHidden).length;

  return (
    <>
      {/*
        Faixa borrada atras da dock, do rodape ate o nivel do topo dela: 24px
        de folga + 80px de altura = 104px.

        A dock ja tem `backdrop-blur` propria, mas so no proprio recorte
        arredondado — o conteudo que passa por baixo dela ao rolar continuava
        nitido nos lados e na folga do rodape, e o card cruzava a dock com a
        borda inteira legivel. O `mask` desfaz o corte reto no topo: sem ele
        fica uma linha horizontal atravessando a tela onde o borrado comeca.

        `pointer-events-none` porque isto cobre 104px de largura total: sem
        isso, engoliria o clique em qualquer coisa embaixo.
      */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-26 backdrop-blur-xs [mask-image:linear-gradient(to_top,black_25%,transparent_100%)]"
      />

      <nav
        aria-label="Navegação principal"
        className="shadow-dock fixed bottom-6 left-1/2 z-50 flex h-20 -translate-x-1/2 items-center rounded-full bg-[color-mix(in_srgb,var(--color-surface-dock)_95%,transparent)] px-4 backdrop-blur-xl lg:px-10"
      >
        <div className="relative flex items-center">
          {/*
            Circulo de 86px a partir de lg — maior que a altura da dock, o que
            o faz transbordar por cima e produzir a leitura de elemento
            elevado. Sombra propria, nao herdada da dock.

            Escondido quando a rota ativa nao tem slot visivel: abaixo de 640px
            Historico e Relatorios saem da dock, e apontar para um slot que nao
            existe deixaria o circulo no item errado.
          */}
          {active && (
            <span
              aria-hidden
              style={{
                "--dock-i": String(index),
                "--dock-i-compact": String(compactIndex),
              } as React.CSSProperties}
              className={cn(
                "border-border bg-surface shadow-dock-fab absolute top-1/2 size-14 -translate-y-1/2 rounded-full border",
                "left-[calc(var(--dock-i-compact)*4rem+0.25rem)]",
                "sm:left-[calc(var(--dock-i)*4rem+0.25rem)]",
                "lg:size-[86px] lg:left-[calc(var(--dock-i)*126px+20px)]",
                "transition-[left] duration-[var(--duration-nav)] ease-[var(--ease-out-expressive)]",
                active.compactHidden && "max-sm:hidden",
              )}
            />
          )}

          {ITEMS.map((item, position) => (
            <DockLink key={item.href} item={item} active={position === index} />
          ))}
        </div>
      </nav>
    </>
  );
}
