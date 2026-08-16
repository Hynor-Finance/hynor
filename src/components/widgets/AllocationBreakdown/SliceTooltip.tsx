"use client";

import { createPortal } from "react-dom";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare } from "@/lib/format";
import type { AssetClass, Decimal } from "@/types/domain";

/** Metade da largura do balão, para grudá-lo no cursor sem sair da janela. */
const HALF_WIDTH = 104;

export type SlicePointer = { x: number; y: number };

/**
 * Balao da fatia apontada.
 *
 * Segue o cursor em vez de escrever no miolo do donut: o miolo cabia o texto,
 * mas obrigava o olho a sair de onde o ponteiro esta para ler o que ele
 * aponta. Aqui a resposta nasce onde a pergunta foi feita.
 *
 * Portal para o `body` porque o card do bento e o contêiner de rolagem da
 * pagina cortariam qualquer coisa posicionada dentro deles — a mesma razao da
 * tooltip de rebalanceamento e do menu de opcoes.
 */
export function SliceTooltip({
  label,
  assetClass,
  share,
  value,
  pointer,
}: {
  label: string;
  assetClass: AssetClass;
  share: number;
  value: Decimal;
  pointer: SlicePointer;
}) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="tooltip"
      /*
        `pop-in` da o efeito de aparecer, e sob `prefers-reduced-motion` a
        regra global zera a duracao — o balao surge pronto, sem condicional.
      */
      className="pop-in shadow-tooltip bg-surface-dock border-border rounded-card pointer-events-none fixed z-50 w-[208px] border px-4 py-3"
      style={{
        top: pointer.y + 18,
        // Preso ao cursor, mas nunca meio fora da janela.
        left: Math.min(
          Math.max(pointer.x, HALF_WIDTH + 8),
          (typeof window === "undefined" ? 1440 : window.innerWidth) - HALF_WIDTH - 8,
        ),
      }}
    >
      <p className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn("size-2 shrink-0 rounded-full", ASSET_COLOR[assetClass])}
        />
        <span className="text-13 min-w-0 truncate">{label}</span>
      </p>

      <p className="mt-2 flex items-baseline justify-between gap-3">
        <span data-sensitive className="text-22 font-semibold">
          {formatShare(share, 1)}
        </span>
        <span data-sensitive className="text-13 text-text-muted">
          {formatCurrency(value)}
        </span>
      </p>
    </div>,
    document.body,
  );
}
