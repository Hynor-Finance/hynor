"use client";

import { ArrowDownLeft, ArrowUpRight, List, MoreHorizontal, Plus, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/cn";

type Item = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Separado e em vermelho, no fim da lista. */
  destructive?: boolean;
};

/**
 * Menu de opcoes do ativo.
 *
 * Vai num portal para o `body` pela mesma razao da tooltip de rebalanceamento:
 * a tabela rola na horizontal, e `overflow` num eixo impede `visible` no
 * outro — dentro dela o menu seria cortado.
 *
 * Padrao de menu completo: Esc fecha e devolve o foco ao gatilho, clique fora
 * fecha, setas andam entre os itens. Sem isso o menu vira uma armadilha de
 * teclado no meio de uma tabela de dez colunas.
 */
export function AssetOptionsMenu({ label, items }: { label: string; items: Item[] }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = (returnFocus = true) => {
    setAnchor(null);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!anchor) return;

    menuRef.current?.querySelector("button")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

      const buttons = [...(menuRef.current?.querySelectorAll("button") ?? [])];
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? current + 1 : current - 1;
      event.preventDefault();
      buttons[Math.max(0, Math.min(buttons.length - 1, next))]?.focus();
    }

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [anchor]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        aria-label={`Opções de ${label}`}
        onClick={(event) =>
          setAnchor(anchor ? null : event.currentTarget.getBoundingClientRect())
        }
        className="text-text-muted hover:text-text hover:bg-surface-sunken grid size-8 place-items-center rounded-full transition-colors"
      >
        <MoreHorizontal size={18} strokeWidth={2} aria-hidden />
      </button>

      {anchor &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Opções de ${label}`}
            className="shadow-tooltip bg-surface-dock border-border rounded-card fixed z-50 w-[248px] border p-1.5"
            style={{
              // Alinhado à direita do gatilho e aberto para a esquerda: a
              // coluna de opções é a última, e abrir para a direita sairia da
              // janela.
              top: anchor.bottom + 8,
              left: Math.max(8, anchor.right - 248),
            }}
          >
            {items.map((item, index) => (
              <div key={item.label}>
                {item.destructive && index > 0 && (
                  <span aria-hidden className="bg-border my-1.5 block h-px" />
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    item.onSelect();
                  }}
                  className={cn(
                    "text-14 hover:bg-surface flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-left transition-colors",
                    item.destructive ? "text-down" : "text-text",
                  )}
                >
                  <item.icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
                  {item.label}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Itens do menu do ativo.
 *
 * So entra aqui o que funciona: registrar um lancamento do ativo, ou ver os
 * que ja existem — no historico, filtrado por ele, onde tambem se exclui.
 */
export function assetMenuItems(
  symbol: string,
  onAddEntry: (type?: "buy" | "sell") => void,
  navigate: (href: string) => void,
  /**
   * Renda fixa com taxa: não se compra mais do mesmo título, só se resgata.
   * Conta de caixa: deposita-se e saca-se, sem quantidade nem preço.
   */
  kind: "traded" | "fixed" | "cash" = "traded",
): Item[] {
  const entries: Item[] =
    kind === "cash"
      ? [
          { label: "Depositar", icon: ArrowDownLeft, onSelect: () => onAddEntry("buy") },
          { label: "Sacar", icon: ArrowUpRight, onSelect: () => onAddEntry("sell") },
        ]
      : kind === "fixed"
        ? [{ label: "Resgatar", icon: ArrowUpRight, onSelect: () => onAddEntry("sell") }]
        : [{ label: "Adicionar lançamento", icon: Plus, onSelect: () => onAddEntry() }];
  return [
    ...entries,
    {
      label: "Ver lançamentos",
      icon: List,
      onSelect: () => navigate(`/investimentos/historico?ativo=${encodeURIComponent(symbol)}`),
    },
  ];
}
