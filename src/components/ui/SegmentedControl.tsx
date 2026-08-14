"use client";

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
 * Seletor de periodo do grafico de performance.
 *
 * Trilho afundado com o item ativo invertendo por completo — fundo branco,
 * texto preto. E o unico lugar do produto onde o branco vira superficie.
 *
 * Navegacao por setas em vez de Tab entre todos os itens: e o padrao WAI-ARIA
 * de tablist e evita que o usuario de teclado precise atravessar cinco paradas
 * para sair do controle.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0) return;

    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + delta + options.length) % options.length];
    onChange(next.value);
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        // `w-fit`: `inline-flex` sozinho ainda estica quando o pai é um flex
        // container, e o controle tem que ficar compacto como no mockup.
        "bg-surface-sunken inline-flex w-fit items-center gap-2 rounded-full p-1",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            // Só o item ativo entra na ordem de tabulação; as setas movem dentro.
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              // Alvos medidos no mockup: pill ativa 35 × 23px, trilho ~285px
              // de largura. O ajuste fino do padding e do gap fica para a
              // Etapa 6, com o card de performance montado ao lado.
              "text-13 h-6 rounded-full px-1.5 font-medium transition-colors",
              active ? "bg-text text-bg" : "text-text-muted hover:text-text",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
