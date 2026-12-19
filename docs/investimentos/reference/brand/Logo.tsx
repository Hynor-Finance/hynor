"use client";

import { useId } from "react";

/**
 * Marca Hynor.
 *
 * Vetorizada a partir dos originais em `docs/reference/brand/` (potrace sobre
 * os PNGs de 1080²) e conferida contra eles por diff de pixel: a divergência
 * é o anti-aliasing de 2px da borda, nada no miolo. Ver `docs/07-marca.md`.
 *
 * O símbolo são dois paralelogramos de cantos arredondados, em escada. No tom
 * `brand` cada um leva o próprio degradê, lima no canto superior esquerdo e
 * verde-água no inferior direito — como no original, não um degradê único
 * atravessando a marca.
 *
 * Client Component por causa do `useId`: com o header renderizando duas
 * instâncias (lockup no desktop, símbolo no mobile) e escondendo uma com
 * `display:none`, um id fixo faria `url(#id)` apontar para o SVG escondido e
 * o degradê não pintaria.
 */

type LogoProps = {
  /** `lockup` (padrão) = símbolo + "Hynor" em uma linha. */
  variant?: "lockup" | "symbol";
  /** `brand` = símbolo em degradê e palavra em papel; `current` = tudo em `currentColor`. */
  tone?: "brand" | "current";
  className?: string;
  /** Título acessível. `null` marca o SVG como decorativo. */
  title?: string | null;
};

/** Os dois paralelogramos, superior esquerdo primeiro. viewBox do símbolo: 303×272. */
const SYMBOL_PATHS = [
  "M4.3 202.5C3.1 201.7 1.7 199.5 1 197.6C0 194.6 1.5 189.8 19.4 136.3C30 104.5 39.9 75.9 41.4 72.8C46.9 61.2 59 48.1 70.6 41.2C85.6 32.4 167.8 -0 175.2 -0C180 0 184 3.5 184 7.8C184 9.4 177.3 32.4 169.1 59.1C146.7 131.6 147 130.8 138.4 141.6C131.1 150.8 122.5 157.6 111.5 163C102.1 167.6 37.1 194.3 19.1 201C9.8 204.4 7.4 204.6 4.3 202.5Z",
  "M119.5 269.5C116.1 266.2 116.3 262.1 120.6 248.1C140.3 184.3 151.7 148.4 154 143.3C158.9 132.1 169.8 119.7 181.4 112.1C185.7 109.3 199.8 102.8 217 95.6C248.5 82.5 266.8 74.8 280.8 68.9C289.7 65.2 294.8 64.2 298.5 65.6C300.5 66.4 303 71.1 303 74.1C303 75.3 299.6 86.9 295.4 99.9C291.2 112.9 283.6 136.8 278.4 153C262.5 202.6 262 203.8 249.2 217.1C237.2 229.7 232.5 232.3 189 249.5C156.4 262.3 129 272 125.2 272C123 272 121.1 271.1 119.5 269.5Z",
] as const;

const WORDMARK_PATH =
  "M152.6 175.8C152.9 174.5 154.8 170.4 156.7 166.7C161.6 156.8 173 131.9 173 131C173 130.1 136.9 50.7 132.8 42.5C131.4 39.8 129.9 36.5 129.6 35.3L128.9 33 L143.2 33L157.6 33 L159.4 36.8C161.9 41.9 181.1 86.2 184 93.3C185.3 96.6 186.7 98.7 187.2 98.2C187.6 97.8 191.4 89.1 195.6 78.9C199.7 68.8 205.7 54.3 208.8 46.7L214.4 33 L228.7 33C236.6 33 243 33.2 243 33.5C243 33.8 235.2 51.7 225.6 73.3C216 94.9 203.6 123.1 198 136C192.4 148.9 186 163.7 183.8 168.8L179.7 178 L165.8 178L151.9 178 L152.6 175.8ZM405 134.4C385.2 130.2 370.5 116.3 365.6 97.4C363.3 88.6 363.5 74.8 366 66.8C371.3 49.7 385.9 36.1 404.3 31.3C412.5 29.2 427.6 29.2 435.9 31.4C453.6 36.2 467.4 47.8 473 62.8C482.9 88.9 472.4 117.9 449 129.3C436 135.7 419.7 137.6 405 134.4ZM0 66.5L0 0 L14 0L28 0 L28.2 25.8L28.5 51.5 L60 51.5L91.5 51.5 L91.8 25.7L92 -0 L106 -0L120 0 L120 66.5L120 133 L106 133L92 133 L91.8 105.2L91.5 77.5 L60 77.5L28.5 77.5 L28.2 105.2L28 133 L14 133L0 133 L0 66.5ZM252 83L252 33 L265.5 33L279 33 L279 38.5L279 44 L284.3 39.7C293.4 32.3 298.7 30.5 311.5 30.5C321.5 30.5 323.1 30.8 328.6 33.3C339.6 38.4 347.5 49 350 62C350.5 64.9 351 82.1 351 100.1L351 133 L337.5 133L324 133 L324 102.2C324 83.7 323.6 70 322.9 67.7C321.6 62.7 315.8 56.4 311.3 54.9C309.4 54.3 304.8 54 301 54.2C292 54.7 285.7 58.4 282.1 65.5L279.5 70.4 L279.2 101.7L278.9 133 L265.4 133L252 133 L252 83ZM489 83L489 32.9 L502.2 33.2L515.5 33.5 L515.8 39.8L516.1 46.2 L520.9 41.7C523.6 39.2 527.6 36.2 530 35C535.7 32.1 547.5 29.7 552.2 30.5L556 31.2 L556 43.6L556 56 L547 56C532.5 56 524.2 60.2 518.7 70.5C516.6 74.3 516.5 76 516.2 103.8L515.9 133 L502.4 133L489 133 L489 83ZM434.6 108.7C447 102.4 452.5 88.5 448.2 74.3C444.1 61.1 435.7 54.8 421 54.2C413 53.8 412.1 54 406 57.2C396 62.4 391 70.9 391 83.1C391 90.8 393.4 97.1 398.6 102.9C404.8 109.8 410.9 112.1 421.5 111.7C427.7 111.4 430.6 110.8 434.6 108.7Z";

const SYMBOL_BOX = { width: 303, height: 272 };
/** Posição da palavra no lockup, medida no original. */
const WORDMARK_OFFSET = { x: 368, y: 64 };
const LOCKUP_WIDTH = 924;

export function Logo({ variant = "lockup", tone = "brand", className, title = "Hynor" }: LogoProps) {
  // `useId` devolve delimitadores que não são seguros em todo seletor.
  const gradientId = `hynor-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const isLockup = variant === "lockup";
  const brand = tone === "brand";
  const symbolFill = brand ? `url(#${gradientId})` : "currentColor";

  return (
    <svg
      viewBox={`0 0 ${isLockup ? LOCKUP_WIDTH : SYMBOL_BOX.width} ${SYMBOL_BOX.height}`}
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title ?? undefined}
      aria-hidden={title === null || undefined}
    >
      {brand && (
        <defs>
          {/* Por objeto: cada paralelogramo do mesmo lima ao mesmo verde-água. */}
          <linearGradient id={gradientId} x1="0.1" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="var(--color-brand-lime)" />
            <stop offset="0.5" stopColor="var(--color-brand-green)" />
            <stop offset="1" stopColor="var(--color-brand-teal)" />
          </linearGradient>
        </defs>
      )}
      {SYMBOL_PATHS.map((path) => (
        <path key={path.slice(0, 12)} d={path} fill={symbolFill} />
      ))}
      {isLockup && (
        <path
          d={WORDMARK_PATH}
          transform={`translate(${WORDMARK_OFFSET.x} ${WORDMARK_OFFSET.y})`}
          fill={brand ? "var(--color-brand-paper)" : "currentColor"}
          fillRule="evenodd"
        />
      )}
    </svg>
  );
}
