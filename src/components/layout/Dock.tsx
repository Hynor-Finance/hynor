"use client";

import {
  ArrowLeftRight,
  CalendarDays,
  ChartColumn,
  ChartCandlestick,
  CircleUser,
  Clock,
  HandCoins,
  LayoutGrid,
  PieChart,
  ReceiptText,
  Target,
  TrendingUp,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useState } from "react";

import { cn } from "@/lib/cn";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Escondido abaixo de 640px quando não está ativo — não cabe na barra. */
  compactHidden?: boolean;
};

export type Product = "financas" | "investimentos";

/** Produto da rota atual. Fora dos dois (Perfil, por exemplo), vale o Finanças. */
export function productOf(pathname: string): Product {
  return pathname === "/investimentos" || pathname.startsWith("/investimentos/") ? "investimentos" : "financas";
}

const PROFILE: NavItem = { label: "Perfil", href: "/perfil", icon: CircleUser };

const ITEMS: Record<Product, NavItem[]> = {
  financas: [
    { label: "Início", href: "/financas", icon: LayoutGrid },
    { label: "Despesas", href: "/financas/despesas", icon: ReceiptText },
    { label: "Receitas", href: "/financas/receitas", icon: HandCoins },
    { label: "Contas", href: "/financas/contas", icon: Wallet },
    { label: "Agenda", href: "/financas/agenda", icon: CalendarDays, compactHidden: true },
    { label: "Fluxo de caixa", href: "/financas/fluxo", icon: TrendingUp },
    { label: "Planejamento", href: "/financas/planejamento", icon: Target, compactHidden: true },
    { label: "Relatórios", href: "/financas/relatorios", icon: ChartColumn, compactHidden: true },
    { label: "Investimentos", href: "/investimentos", icon: ArrowLeftRight, compactHidden: true },
    PROFILE,
  ],
  investimentos: [
    { label: "Início", href: "/investimentos", icon: LayoutGrid },
    { label: "Carteira", href: "/investimentos/carteira", icon: PieChart },
    { label: "Histórico", href: "/investimentos/historico", icon: Clock, compactHidden: true },
    { label: "Proventos", href: "/investimentos/proventos", icon: HandCoins },
    { label: "Relatórios", href: "/investimentos/relatorios", icon: Zap, compactHidden: true },
    { label: "Terminal", href: "/investimentos/terminal", icon: ChartCandlestick },
    { label: "Finanças", href: "/financas", icon: ArrowLeftRight, compactHidden: true },
    PROFILE,
  ],
};

/**
 * O item mais específico que contém a rota: `/investimentos/carteira/distribuicao`
 * acende Carteira, e o Início do produto só acende na própria raiz.
 */
function hrefFor(items: NavItem[], pathname: string): string | null {
  const home = items[0].href;
  const item = items.find(
    (entry) => entry.href !== home && (pathname === entry.href || pathname.startsWith(`${entry.href}/`)),
  );
  if (item) return item.href;
  return pathname === home ? home : null;
}

const EASE = "duration-[var(--duration-nav)] ease-[var(--ease-out-expressive)] motion-reduce:transition-none";

function NavLink({ item, active, onSelect }: { item: NavItem; active: boolean; onSelect: () => void }) {
  const Icon = item.icon;

  return (
    <li className={cn(item.compactHidden && !active && "max-sm:hidden")}>
      <Link
        href={item.href}
        onClick={onSelect}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        title={active ? undefined : item.label}
        className={cn(
          "press flex h-11 items-center rounded-full border",
          "transition-[background-color,border-color,box-shadow,padding,color]",
          EASE,
          active
            ? "bg-surface-dock border-border text-text shadow-nav px-4"
            : "bg-nav-idle border-nav-idle-edge text-text-muted hover:text-text px-3",
        )}
      >
        <Icon size={18} strokeWidth={active ? 2.25 : 1.75} aria-hidden className="shrink-0" />

        {/*
          O rótulo abre e fecha pela coluna do grid (0fr ↔ 1fr): é o jeito de
          animar até a largura natural do texto sem medi-lo. O clicado abre
          enquanto o anterior fecha, na mesma duração.
        */}
        <span
          aria-hidden
          className={cn(
            "grid transition-[grid-template-columns,opacity,margin]",
            EASE,
            active ? "ms-2 grid-cols-[1fr] opacity-100" : "ms-0 grid-cols-[0fr] opacity-0",
          )}
        >
          <span className="text-14 overflow-hidden font-medium whitespace-nowrap">{item.label}</span>
        </span>
      </Link>
    </li>
  );
}

/**
 * Navegação principal: pílulas no topo, a rota ativa aberta com ícone e nome,
 * as demais só o ícone em círculo.
 *
 * Mora no layout do painel, e não no header de cada página, para sobreviver à
 * troca de rota: é isso que deixa o item anterior fechar enquanto o novo abre.
 * A partir de xl fica sobre a coluna central do header; abaixo disso não cabe
 * ao lado da saudação e das ações, e vira uma barra fixa no rodapé.
 *
 * O clique acende o item na hora (`pending`), sem esperar a rota carregar —
 * senão a animação começaria com atraso e o clique pareceria perdido.
 */
export function Dock() {
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);

  // Rota chegou: o estado otimista já não é necessário.
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setPending(null);
  }

  const items = ITEMS[productOf(pathname)];
  const activeHref = pending ?? hrefFor(items, pathname);

  return (
    <>
      {/* Abaixo de xl a barra flutua sobre o conteúdo: faixa borrada atrás,
          para o card que passa por baixo não cruzar a barra nítido. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-22 backdrop-blur-xs [mask-image:linear-gradient(to_top,black_25%,transparent_100%)] xl:hidden"
      />

      <nav
        aria-label="Navegação principal"
        className={cn(
          "fixed bottom-4 left-1/2 z-50 -translate-x-1/2",
          "shadow-dock border-border rounded-full border bg-[color-mix(in_srgb,var(--color-surface-dock)_85%,transparent)] p-1.5 backdrop-blur-xl",
          // Topo, no fluxo da página (rola junto com o header), sem barra.
          "xl:absolute xl:top-[var(--header-py)] xl:bottom-auto xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none xl:backdrop-blur-none",
        )}
      >
        <ul className="flex items-center gap-1.5">
          {items.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={item.href === activeHref}
              onSelect={() => setPending(item.href)}
            />
          ))}
        </ul>
      </nav>
    </>
  );
}
