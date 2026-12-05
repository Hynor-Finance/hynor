import { cn } from "@/lib/cn";
import type { AssetClass } from "@/types/domain";

/**
 * Ícones de classe de ativo — desenhados aqui, não importados.
 *
 * O `lucide-react` cobre o resto do produto, mas não tem glifo para "FII" nem
 * para "Tesouro Direto", e montar essas ideias colando dois ícones prontos sai
 * pior do que desenhar. Estes seguem a mesma métrica do lucide — grade de
 * 24px, traço de 1,6, pontas e junções arredondadas — para conviverem lado a
 * lado sem parecerem de dois conjuntos.
 *
 * **Sem moldura e sem cor de classe.** O traço sozinho, em cinza: a cor da
 * classe já está na bolinha da legenda, na fatia do donut e na barra de
 * participação, e repeti-la num quarto lugar transformava cada linha da lista
 * num bloco colorido competindo com os números. Quem quiser outra cor passa
 * `className` — o desenho usa `currentColor`.
 */
const PATHS: Record<AssetClass, React.ReactNode> = {
  // Ações: dois candles com pavio — o gesto do mercado à vista.
  stocks: (
    <>
      <path d="M7.5 3.5v3M7.5 17.5v3" />
      <rect x="4.5" y="6.5" width="6" height="11" rx="1.8" />
      <path d="M16.5 5.5v3M16.5 15.5v3" />
      <rect x="13.5" y="8.5" width="6" height="7" rx="1.8" />
    </>
  ),

  // ETFs internacionais: globo com meridiano.
  etf: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.4 2.5 3.6 5.4 3.6 8.5S14.4 18 12 20.5C9.6 18 8.4 15.1 8.4 12S9.6 6 12 3.5Z" />
    </>
  ),

  // FIIs: torre com janelas e um anexo mais baixo.
  reit: (
    <>
      <path d="M5 20.5V6a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 6v14.5" />
      <path d="M14 11h4a1.5 1.5 0 0 1 1.5 1.5v8" />
      <path d="M3 20.5h18" />
      <path d="M8 8h3M8 12h3M8 16h3" />
    </>
  ),

  // Renda fixa: o símbolo de porcentagem — a taxa é o que define a classe.
  fixed: (
    <>
      <circle cx="7.5" cy="7.5" r="2.75" />
      <circle cx="16.5" cy="16.5" r="2.75" />
      <path d="M18.5 5.5 5.5 18.5" />
    </>
  ),

  // Cripto: losango com a faixa central.
  crypto: (
    <>
      <path d="M12 2.8 20.5 12 12 21.2 3.5 12Z" />
      <path d="M7.5 12h9" />
    </>
  ),

  // BDRs: certificado com selo.
  bdr: (
    <>
      <path d="M16.5 12.5V5A1.5 1.5 0 0 0 15 3.5H5.5A1.5 1.5 0 0 0 4 5v14a1.5 1.5 0 0 0 1.5 1.5h6" />
      <path d="M7 7.5h6M7 11h6M7 14.5h3" />
      <circle cx="17.5" cy="17" r="3.5" />
    </>
  ),

  // Stocks: linha de preço subindo, para não repetir os candles das ações.
  "stocks-us": (
    <>
      <path d="M3.5 19.5h17" />
      <path d="m5.5 15.5 4.5-5 3 3 5.5-6.5" />
      <path d="M14.5 7h4v4" />
    </>
  ),

  // REITs: duas torres, para separar do prédio único dos FIIs.
  "reits-us": (
    <>
      <path d="M3 20.5h18" />
      <path d="M5.5 20.5V9.5l5-3v14" />
      <path d="M10.5 20.5V6l6 2.5v12" />
      <path d="M13 11h1.5M13 14.5h1.5" />
    </>
  ),

  // Fundos: cotas empilhadas — a ideia de patrimônio somado de muita gente.
  funds: (
    <>
      <path d="M12 3.5 20.5 8 12 12.5 3.5 8Z" />
      <path d="M3.5 12 12 16.5 20.5 12" />
      <path d="M3.5 16 12 20.5 20.5 16" />
    </>
  ),

  // Previdência: guarda-chuva — proteção para mais tarde.
  pension: (
    <>
      <path d="M3.5 12a8.5 8.5 0 0 1 17 0Z" />
      <path d="M12 12v6a2.5 2.5 0 0 1-5 0" />
      <path d="M12 3.5v-1" />
    </>
  ),

  // Caixa e reserva: carteira de bolso.
  cash: (
    <>
      <path d="M4 7.5h14.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2H16v3.5" />
      <path d="M20.5 12h-4a1.75 1.75 0 0 0 0 3.5h4" />
    </>
  ),

  // Tesouro Direto: frontão e colunas.
  treasury: (
    <>
      <path d="M12 3.5 20.5 9H3.5Z" />
      <path d="M3.5 20.5h17" />
      <path d="M7 11.5v6M12 11.5v6M17 11.5v6" />
    </>
  ),

  // Outros: asterisco, deliberadamente sem tema.
  other: (
    <>
      <path d="M12 4.5v15M5.5 8.25l13 7.5M18.5 8.25l-13 7.5" />
    </>
  ),
};

export function AssetIcon({
  assetClass,
  className,
}: {
  assetClass: AssetClass;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("text-text-muted shrink-0", className)}
    >
      {PATHS[assetClass]}
    </svg>
  );
}
