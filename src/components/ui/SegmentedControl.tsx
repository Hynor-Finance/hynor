"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

type Option<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Rótulo do grupo, obrigatório: "1D/7D/1M" não se explica sozinho. */
  label: string;
  className?: string;
};

/**
 * Escolha entre poucas opções: trilho afundado com borda e uma pílula que
 * desliza até a opção ativa. A pílula usa a mesma superfície da rota ativa
 * no dock (`bg-surface-dock` + `shadow-nav`), então o produto tem um só
 * jeito de dizer "selecionado".
 *
 * Opções com largura igual (`auto-cols-fr`): o controle fica equilibrado
 * mesmo com rótulos de tamanhos diferentes.
 *
 * Navegação por setas em vez de Tab entre todos os itens: é o padrão WAI-ARIA
 * de tablist e evita que o usuário de teclado atravesse todas as paradas
 * para sair do controle.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(
    null,
  );

  // Mede o botão ativo para posicionar a pílula; refaz quando o trilho muda
  // de tamanho (fonte carregando, modal abrindo, tela girando).
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      const active = track.querySelector<HTMLElement>('[aria-selected="true"]');
      if (active)
        setThumb({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [value, options]);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0) return;

    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + delta + options.length) % options.length];
    onChange(next.value);
    trackRef.current
      ?.querySelector<HTMLElement>(`[data-value="${next.value}"]`)
      ?.focus();
  }

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        // `w-fit`: sem isso o grid estica quando o pai é flex.
        "bg-surface-sunken border-border relative inline-grid w-fit auto-cols-fr grid-flow-col items-center rounded-full border p-1",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "bg-surface-dock border-border shadow-nav pointer-events-none absolute inset-y-1 rounded-full border",
          "transition-[left,width,opacity] duration-[var(--duration-nav)] ease-[var(--ease-out-expressive)] motion-reduce:transition-none",
          thumb ? "opacity-100" : "opacity-0",
        )}
        style={thumb ? { left: thumb.left, width: thumb.width } : undefined}
      />
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            data-value={option.value}
            aria-selected={active}
            // Só o item ativo entra na ordem de tabulação; as setas movem dentro.
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              "text-13 focus-visible:outline-focus relative z-10 h-8 rounded-full px-4 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 motion-reduce:transition-none",
              active ? "text-text" : "text-text-muted hover:text-text",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
