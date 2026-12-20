"use client";

import { Landmark, LineChart } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { productOf, type Product } from "@/components/layout/Dock";
import { cn } from "@/lib/cn";

const PRODUCTS: { id: Product; label: string; href: string; icon: typeof Landmark }[] = [
  { id: "financas", label: "Finanças", href: "/financas", icon: Landmark },
  { id: "investimentos", label: "Investimentos", href: "/investimentos", icon: LineChart },
];

/**
 * Ao lado da marca: troca entre Finanças e Investimentos. Links de verdade
 * (cada produto tem a própria rota), com o atual marcado por `aria-current`
 * e pelo fundo, nunca só pela cor. Abaixo de 640px fica só o ícone.
 */
export function ProductSwitch({ className }: { className?: string }) {
  const current = productOf(usePathname());
  return (
    <nav aria-label="Produto" className={cn("bg-surface-sunken border-border inline-flex items-center rounded-full border p-1", className)}>
      {PRODUCTS.map(({ id, label, href, icon: Icon }) => {
        const active = id === current;
        return (
          <Link
            key={id}
            href={href}
            aria-current={active ? "page" : undefined}
            aria-label={label}
            title={label}
            className={cn(
              "text-13 press flex h-8 items-center gap-1.5 rounded-full border px-3 font-medium whitespace-nowrap transition-colors motion-reduce:transition-none max-sm:px-2",
              active ? "bg-surface-dock border-border text-text shadow-nav" : "text-text-muted hover:text-text border-transparent",
            )}
          >
            <Icon size={15} strokeWidth={active ? 2.25 : 1.75} aria-hidden className="shrink-0" />
            <span className="max-sm:hidden">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
