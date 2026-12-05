import { AssetIcon } from "@/components/ui/AssetIcon";
import { cn } from "@/lib/cn";
import type { AnalysisDirection, AnalysisPost, AssetClass } from "@/types/domain";

/** Cor de cada classe como texto — o desenho inteiro herda dela por `currentColor`. */
const ASSET_TEXT: Record<AssetClass, string> = {
  stocks: "text-asset-stocks",
  etf: "text-asset-etf",
  reit: "text-asset-reit",
  fixed: "text-asset-fixed",
  crypto: "text-asset-crypto",
  bdr: "text-asset-bdr",
  "stocks-us": "text-asset-stocks-us",
  "reits-us": "text-asset-reits-us",
  funds: "text-asset-funds",
  pension: "text-asset-pension",
  cash: "text-asset-cash",
  treasury: "text-asset-treasury",
  other: "text-asset-other",
};

/**
 * Cor da linha, pela direção — e não pela classe do ativo.
 *
 * O fundo diz **de que assunto** é a análise; a linha diz **para onde**. Uma
 * curva verde descendo numa análise de queda contradiria a regra mais básica do
 * sistema, onde verde é alta.
 */
const TREND_COLOR: Record<AnalysisDirection, string> = {
  alta: "var(--color-up)",
  baixa: "var(--color-down)",
  neutro: "var(--color-text-muted)",
};

/** Linha do preço no fundo da capa, na direção que a análise defende. */
const TREND_PATH: Record<AnalysisDirection, string> = {
  alta: "M0 150 L60 132 L120 138 L180 104 L240 96 L300 62 L360 40 L400 26",
  baixa: "M0 34 L60 52 L120 46 L180 82 L240 74 L300 112 L360 132 L400 150",
  neutro: "M0 96 L60 78 L120 104 L180 84 L240 108 L300 82 L360 100 L400 90",
};

/**
 * Capa da analise.
 *
 * **Desenhada, nao fotografada.** Enquanto nao ha imagem carregada, a capa sai
 * do proprio conteudo: a cor da classe do ativo, a linha na direcao que a
 * analise defende e o codigo do ativo em corpo grande. Foto de banco de imagens
 * diria menos e envelheceria pior.
 *
 * Quando `post.cover` existir — upload da fase 2 —, ela e usada no lugar, sem
 * mexer em mais nada.
 */
export function PostCover({
  post,
  className,
  compact = false,
}: {
  post: AnalysisPost;
  className?: string;
  /** `true` no cartão da lista, onde não cabe o código do ativo em 64px. */
  compact?: boolean;
}) {
  if (post.cover) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={post.cover}
        alt=""
        className={cn("bg-surface-sunken size-full object-cover", className)}
      />
    );
  }

  const tone = post.assetClass ? ASSET_TEXT[post.assetClass] : "text-text-muted";

  return (
    <svg
      viewBox="0 0 400 225"
      preserveAspectRatio="none"
      aria-hidden
      focusable="false"
      className={cn("bg-surface-sunken size-full", tone, className)}
    >
      <defs>
        {/*
          `currentColor` nas paradas: o gradiente vem da cor da classe, e trocar
          a classe do post troca a capa sem tocar aqui.

          Opacidade baixa de propósito. A cor da classe e a cor da direção são
          duas, e nem sempre concordam — verde de "ação" com vermelho de "queda"
          somados a plena carga viram um marrom que não é nenhum dos dois.
        */}
        <linearGradient id={`cover-${post.id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.02" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.12" />
        </linearGradient>

        <linearGradient id={`fade-${post.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={TREND_COLOR[post.direction]} stopOpacity="0.16" />
          <stop offset="1" stopColor={TREND_COLOR[post.direction]} stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="400" height="225" fill={`url(#cover-${post.id})`} />

      {/* Área sob a linha, para a curva não flutuar solta no vão. */}
      <path
        d={`${TREND_PATH[post.direction]} L400 225 L0 225 Z`}
        fill={`url(#fade-${post.id})`}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={TREND_PATH[post.direction]}
        fill="none"
        stroke={TREND_COLOR[post.direction]}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />

      {!compact && post.symbol && (
        <text
          x="28"
          y="72"
          fill="currentColor"
          fillOpacity="0.35"
          fontSize="44"
          fontWeight="600"
          letterSpacing="-1"
        >
          {post.symbol}
        </text>
      )}
    </svg>
  );
}

/** O ícone da classe sobre a capa, no canto — a etiqueta silenciosa do assunto. */
export function PostCoverBadge({ post }: { post: AnalysisPost }) {
  if (!post.assetClass) return null;

  return (
    <span
      aria-hidden
      className="bg-surface-dock/80 border-border absolute top-3 left-3 grid size-8 place-items-center rounded-full border backdrop-blur-sm"
    >
      <AssetIcon assetClass={post.assetClass} className="size-4" />
    </span>
  );
}
