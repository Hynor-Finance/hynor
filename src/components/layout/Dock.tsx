"use client";

import {
  CircleUser,
  Clock,
  GraduationCap,
  LayoutGrid,
  PieChart,
  Wallet,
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

const LEFT_ITEMS: DockItem[] = [
  { label: "Educação", href: "/educacao", icon: GraduationCap },
  { label: "Carteira", href: "/carteira", icon: PieChart },
  { label: "Histórico", href: "/historico", icon: Clock, compactHidden: true },
];

const RIGHT_ITEMS: DockItem[] = [
  { label: "Mercado", href: "/mercado", icon: Wallet },
  { label: "Relatórios", href: "/relatorios", icon: Zap, compactHidden: true },
  { label: "Perfil", href: "/perfil", icon: CircleUser },
];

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
        "relative grid h-14 w-16 place-items-center rounded-full transition-colors lg:w-[126px]",
        item.compactHidden && "max-sm:hidden",
        active ? "text-text" : "text-text-muted hover:text-text",
      )}
    >
      <Icon size={24} strokeWidth={1.75} aria-hidden />
      {active && (
        <span aria-hidden className="bg-text absolute bottom-1.5 size-1 rounded-full" />
      )}
    </Link>
  );
}

/**
 * Navegacao principal. O produto abandona a sidebar: tudo vive nesta dock
 * flutuante, ancorada 24px acima do rodape e centralizada.
 *
 * Sete itens, como no mockup, mas nao os mesmos sete: o Inicio nao tem entrada
 * propria com icone de casa — e o circulo central, os quatro quadrados. O
 * seletor de widgets, que antes ocupava esse circulo, continua acessivel pelo
 * botao "Adicionar widget" do header. A vaga aberta na esquerda ficou com
 * Educacao, o que devolve tres itens de cada lado e o circulo ao meio exato.
 */
export function Dock() {
  const pathname = usePathname();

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
        {LEFT_ITEMS.map((item) => (
          <DockLink key={item.href} item={item} active={pathname === item.href} />
        ))}

        {/*
          Botao central: circulo de 86px, maior que a altura da dock (80px), o
          que o faz transbordar por cima — e o que produz a leitura de elemento
          elevado. Sombra propria, nao herdada da dock.

          **E o Inicio.** Nao existe icone de casa na dock: os quatro quadrados
          no centro sao a rota `/`.
        */}
        <div className="grid w-16 place-items-center lg:w-[126px]">
          <Link
            href="/"
            aria-label="Início"
            aria-current={pathname === "/" ? "page" : undefined}
            className={cn(
              "bg-surface text-text shadow-dock-fab grid size-14 -translate-y-0.5 place-items-center rounded-full border transition-colors lg:size-[86px]",
              pathname === "/" ? "border-focus" : "border-border hover:border-focus",
            )}
          >
            <LayoutGrid size={24} strokeWidth={1.75} aria-hidden />
          </Link>
        </div>

        {RIGHT_ITEMS.map((item) => (
          <DockLink key={item.href} item={item} active={pathname === item.href} />
        ))}
      </nav>
    </>
  );
}
