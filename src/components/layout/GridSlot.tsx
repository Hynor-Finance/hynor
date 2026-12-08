"use client";

import { EyeOff, GripVertical, Pencil } from "lucide-react";

import { cn } from "@/lib/cn";

type GridSlotProps = {
  title: string;
  children: React.ReactNode;
  /** Takes the widget off the panel. */
  onHide?: () => void;
  /** This card is in edit mode: it jiggles, shows the corner handle and locks its content. */
  editing?: boolean;
  /** Puts this card in edit mode — the pencil. */
  onToggleEdit?: () => void;
  /** Corner resize handle. Only in edit mode. */
  handle?: React.ReactNode;
  /** Jiggle offset, so the cards do not sway in unison. */
  jiggleDelay?: string;
  /** Card following the pointer. */
  dragging?: boolean;
  /** Starts a drag anywhere on the card (after a few px, so inner buttons still click). */
  onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
  /** Arrow keys on the grip move the card. */
  onGripKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
};

/**
 * One card of the free-form bento: the controls around the widget.
 *
 * The geometry lives in the grid cell that wraps this, never here. The drag
 * itself is driven by `BentoGrid`, which owns the layout; this only reports
 * the pointer and renders the state.
 *
 * Two ways to move, on purpose: the pointer on the whole card, and the arrow
 * keys on a dedicated grip — a real `<button>`, reachable by Tab, because the
 * card is a container of links and buttons and cannot be one itself.
 */
export function GridSlot({
  title,
  children,
  onHide,
  editing = false,
  onToggleEdit,
  handle,
  jiggleDelay,
  dragging = false,
  onPointerDown,
  onGripKeyDown,
}: GridSlotProps) {
  return (
    <div
      onPointerDown={onPointerDown}
      style={{ animationDelay: jiggleDelay }}
      className={cn(
        /**
         * `min-w-0` matters: a grid item starts at `min-width: auto` and will
         * not shrink below its content — the 477px heatmap would push the
         * whole column out instead of scrolling inside the card.
         */
        "group/slot relative h-full min-w-0 cursor-grab touch-pan-y lg:touch-none",
        dragging && "cursor-grabbing [&_*]:pointer-events-none",
        editing && !dragging && "jiggle",
      )}
    >
      <button
        type="button"
        aria-label={`Mover ${title}. Setas trocam de lugar com o vizinho.`}
        aria-roledescription="widget arrastável"
        title="Arraste para mover"
        onKeyDown={onGripKeyDown}
        className={cn(
          "border-border bg-surface-dock text-text-muted absolute -top-2 -left-2 z-10 max-lg:hidden",
          "grid size-7 place-items-center rounded-full border opacity-0 transition-opacity",
          // `focus:` as well: the grip must show when focus arrives from code.
          "group-hover/slot:opacity-100 focus:opacity-100 focus-visible:opacity-100",
          "hover:text-text",
          (dragging || editing) && "opacity-100",
        )}
      >
        <GripVertical size={14} strokeWidth={2} aria-hidden />
      </button>

      {onHide && (
        <button
          type="button"
          aria-label={`Ocultar ${title}`}
          title="Ocultar do painel"
          // Otherwise the click would start a drag.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onHide}
          className={cn(
            "border-border bg-surface-dock text-text-muted absolute -top-2 left-6 z-10",
            "press grid size-7 place-items-center rounded-full border opacity-0",
            "group-hover/slot:opacity-100 focus:opacity-100 focus-visible:opacity-100",
            "hover:text-text",
            editing && "opacity-100",
            dragging && "hidden",
          )}
        >
          <EyeOff size={13} strokeWidth={2} aria-hidden />
        </button>
      )}

      {/* Only enters the mode. Leaving is the "Concluir" bar or Esc. */}
      {onToggleEdit && !editing && (
        <button
          type="button"
          aria-label={`Redimensionar ${title}`}
          title="Redimensionar"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggleEdit}
          className={cn(
            "border-border bg-surface-dock text-text-muted hover:text-text absolute -top-2 -right-2 z-10 max-lg:hidden",
            "press grid size-7 place-items-center rounded-full border opacity-0",
            "group-hover/slot:opacity-100 focus:opacity-100 focus-visible:opacity-100",
            dragging && "hidden",
          )}
        >
          <Pencil size={13} strokeWidth={2} aria-hidden />
        </button>
      )}

      {editing && !dragging && handle}

      {/*
        In edit mode the content locks: a click on the card is for dragging,
        not for switching the chart period. The dashed outline says the card
        is loose.
      */}
      <div
        data-bento-content
        inert={editing || dragging}
        className={cn(
          "rounded-card h-full w-full",
          editing && "outline-up/60 pointer-events-none outline-1 outline-offset-2 outline-dashed",
          dragging && "shadow-dock rotate-1",
        )}
      >
        {children}
      </div>
    </div>
  );
}
