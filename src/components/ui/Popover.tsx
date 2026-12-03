"use client";

import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";

type PopoverProps = {
  /** Conteudo do gatilho — o botao em si e deste componente. */
  trigger: React.ReactNode;
  /** Rotulo acessivel do gatilho e do painel. */
  label: string;
  triggerClassName: string;
  /** Largura do painel. Padrao: 320px. */
  panelClassName?: string;
  /** Avisado na abertura — ex.: marcar notificacoes como vistas. */
  onOpen?: () => void;
  /** Recebe `close` para que um item do painel feche ao agir. */
  children: (close: () => void) => React.ReactNode;
};

/**
 * Painel flutuante ancorado ao gatilho, aberto para a esquerda.
 *
 * O padrao que todo menu do header precisa: Esc fecha e devolve o foco ao
 * gatilho, clique fora fecha, e o foco entra no primeiro controle do painel.
 * Sem portal: o header nao corta nada, e ficar na arvore mantem a ordem de Tab.
 */
export function Popover({
  trigger,
  label,
  triggerClassName,
  panelClassName,
  onOpen,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    rootRef.current
      ?.querySelector<HTMLElement>("[data-popover-panel] a, [data-popover-panel] button")
      ?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        className={cn(triggerClassName, open && "border-focus text-text")}
      >
        {trigger}
      </button>

      {open && (
        <div
          id={panelId}
          data-popover-panel
          role="dialog"
          aria-label={label}
          className={cn(
            "shadow-tooltip bg-surface-dock border-border rounded-card drop-in absolute top-full right-0 z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] border p-1.5",
            panelClassName,
          )}
        >
          {/* Fechar por um item nao devolve o foco: o item em geral navega. */}
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
