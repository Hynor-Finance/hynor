"use client";

import { MoveDiagonal2, MoveHorizontal, MoveVertical } from "lucide-react";

import { cn } from "@/lib/cn";

export type HandlePlacement = {
  /** Lado da borda de largura: o da coluna vizinha. `null` = largura travada. */
  side: "left" | "right" | null;
  /** Divisa que a alca move: a de baixo, ou a de cima no ultimo card. `null` = altura travada. */
  edge: "top" | "bottom" | null;
};

/**
 * Em cima, a alca recua do canto: na esquerda ja moram as alcas de mover e
 * ocultar. Continua sobre a borda que ela move.
 */
const CORNER = {
  "bottom-right": "-right-2 -bottom-2",
  "bottom-left": "-left-2 -bottom-2",
  "top-right": "-right-2 -top-2",
  "top-left": "left-14 -top-2.5",
} as const;

/**
 * Alca de redimensionar, no canto que ela de fato move.
 *
 * O cursor diz o eixo livre: diagonal quando largura e altura mudam, reto
 * quando so uma delas pode. No teclado, as setas fazem o mesmo — a alca e um
 * `<button>` de verdade, e o redimensionamento nao depende de mouse.
 */
export function ResizeHandle({
  title,
  placement,
  label,
  active,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onKeyDown,
}: {
  title: string;
  placement: HandlePlacement;
  /** Tamanho atual, mostrado durante o gesto. */
  label: string | null;
  active: boolean;
  onPointerDown: React.PointerEventHandler<HTMLButtonElement>;
  /** Optional: the bento follows the gesture on the window. */
  onPointerMove?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerUp?: React.PointerEventHandler<HTMLButtonElement>;
  onKeyDown: React.KeyboardEventHandler<HTMLButtonElement>;
}) {
  const { side, edge } = placement;
  const vertical = edge ?? "bottom";
  const horizontal = side ?? "right";
  const corner = CORNER[`${vertical}-${horizontal}`];

  const both = side !== null && edge !== null;
  const Icon = both ? MoveDiagonal2 : side ? MoveHorizontal : MoveVertical;

  // Diagonal de cima-esquerda a baixo-direita e `nwse`; a outra, `nesw`.
  const diagonal = (vertical === "bottom") === (horizontal === "right") ? "cursor-nwse-resize" : "cursor-nesw-resize";
  const cursor = both ? diagonal : side ? "cursor-ew-resize" : "cursor-ns-resize";

  return (
    <>
      <button
        type="button"
        aria-label={`Redimensionar ${title}. Setas mudam largura e altura.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className={cn(
          "absolute z-20 grid size-8 touch-none place-items-center rounded-full border max-lg:hidden",
          "press shadow-tooltip",
          active ? "border-up bg-up text-bg scale-110" : "border-border bg-surface-dock text-text hover:border-up hover:text-up",
          corner,
          cursor,
          // Gira o icone diagonal para apontar para o canto certo.
          both && diagonal === "cursor-nesw-resize" && "[&>svg]:-scale-x-100",
        )}
      >
        <Icon size={15} strokeWidth={2} aria-hidden />
      </button>

      {label && (
        <span
          aria-live="polite"
          className="text-12 bg-surface-dock border-border shadow-tooltip pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3 py-1.5 font-medium whitespace-nowrap tabular-nums max-lg:hidden"
        >
          {label}
        </span>
      )}
    </>
  );
}
