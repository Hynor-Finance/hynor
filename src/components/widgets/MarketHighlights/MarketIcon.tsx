import { useId } from "react";

import { cn } from "@/lib/cn";
import type { MarketHighlightId } from "@/types/domain";

/**
 * Ícones da Hynor para os índices de mercado.
 *
 * Mesma família: traço de 1,6 no degradê do símbolo da marca (lima →
 * verde-água, `docs/07-marca.md`), dentro de um ladrilho petróleo. Cada
 * desenho diz o que o índice mede — velas para a bolsa, a moeda para o dólar,
 * prédios para os fundos imobiliários, barras e estrela para Wall Street — em
 * vez de bandeiras e emojis, que mudam de cara em cada sistema.
 */
const GLYPHS: Record<MarketHighlightId, React.ReactNode> = {
  // Ibovespa: três velas em alta.
  ibov: (
    <>
      <path d="M6 8.5v11M12 5v11.5M18 2.5v10" />
      <rect x="4.25" y="11" width="3.5" height="6" rx="1" />
      <rect x="10.25" y="7.5" width="3.5" height="6.5" rx="1" />
      <rect x="16.25" y="4.5" width="3.5" height="5.5" rx="1" />
    </>
  ),
  // Dólar: a moeda com o cifrão.
  usd: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.6 9.3c-.45-.95-1.4-1.55-2.5-1.55h-.4c-1.35 0-2.45.9-2.45 2.1 0 1.15.9 1.8 2.2 2.05l1.1.2c1.35.25 2.3 1 2.3 2.2 0 1.25-1.1 2.15-2.45 2.15h-.5c-1.15 0-2.1-.6-2.55-1.55M12 5.9v1.85M12 16.45v1.75" />
    </>
  ),
  // IFIX: dois prédios, o mais alto com janelas.
  ifix: (
    <>
      <path d="M3 20.5h18" />
      <path d="M5.5 20.5V6.2c0-.7.55-1.2 1.2-1.2h5.6c.65 0 1.2.5 1.2 1.2v14.3" />
      <path d="M13.5 20.5v-9.8c0-.65.55-1.2 1.2-1.2h2.6c.65 0 1.2.55 1.2 1.2v9.8" />
      <path d="M8.5 9h1.5M8.5 12.5h1.5M8.5 16h1.5M15.75 13.5h.5M15.75 17h.5" />
    </>
  ),
  // S&P 500: barras subindo sob uma estrela.
  spx: (
    <>
      <path d="M6.5 2.8l1.05 2.15 2.35.35-1.7 1.65.4 2.35-2.1-1.1-2.1 1.1.4-2.35-1.7-1.65 2.35-.35z" />
      <path d="M3 20.5h18" />
      <path d="M7 20.5v-6M12 20.5v-8.5M17 20.5V9" />
      <path d="M13.5 6.5l3.5-3 3.5 3" />
    </>
  ),
};

export function MarketIcon({ id, className }: { id: MarketHighlightId; className?: string }) {
  // Um degradê por instância: dois ids iguais no documento fariam o segundo
  // ícone pintar com o gradiente do primeiro — ou com nenhum.
  const gradient = `market-icon-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <span
      aria-hidden
      className={cn(
        "border-border bg-surface-sunken grid size-8 shrink-0 place-items-center rounded-avatar border",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <linearGradient id={gradient} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--color-brand-lime)" />
            <stop offset="0.5" stopColor="var(--color-brand-green)" />
            <stop offset="1" stopColor="var(--color-brand-teal)" />
          </linearGradient>
        </defs>
        <g stroke={`url(#${gradient})`} strokeWidth={1.6}>
          {GLYPHS[id]}
        </g>
      </svg>
    </span>
  );
}
