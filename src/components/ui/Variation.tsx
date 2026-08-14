import { Pill } from "@/components/ui/Pill";
import { cn } from "@/lib/cn";
import {
  TREND_ARROW,
  formatPercent,
  formatSignedCurrency,
  trendOf,
  type MoneyInput,
} from "@/lib/format";

type VariationProps = {
  /** Pontos percentuais (`1.25`) ou valor monetário, conforme `unit`. */
  value: number;
  unit?: "percent" | "currency";
  /**
   * `tinted` = pill com fundo na cor da direção, usada no card de portfólio.
   * `plain` = só texto colorido, usada nas linhas de destaques do mercado.
   */
  tone?: "tinted" | "plain";
  /** `md` iguala o corpo da linha nos destaques do mercado. */
  size?: "sm" | "md";
  className?: string;
};

const TREND_TEXT: Record<ReturnType<typeof trendOf>, string> = {
  up: "text-up",
  down: "text-down",
  flat: "text-text-muted",
};

const TREND_TINT: Record<ReturnType<typeof trendOf>, string> = {
  up: "bg-up/10",
  down: "bg-down/10",
  flat: "bg-white/5",
};

/** Palavra da direção, lida por leitor de tela no lugar do glifo de seta. */
const TREND_WORD: Record<ReturnType<typeof trendOf>, string> = {
  up: "alta de",
  down: "baixa de",
  flat: "estável em",
};

/**
 * Variacao percentual ou monetaria.
 *
 * Cor nunca carrega a informacao sozinha: a seta e um segundo canal para quem
 * nao distingue verde de vermelho. E como leitor de tela nao anuncia glifo de
 * seta de forma confiavel, a direcao tambem vai por extenso num `sr-only` —
 * o resultado lido e "alta de 1,25%", nao "seta para cima 1,25%".
 */
export function Variation({
  value,
  unit = "percent",
  tone = "plain",
  size = "sm",
  className,
}: VariationProps) {
  const trend = trendOf(value);
  const magnitude = unit === "percent" ? formatPercent(value) : formatSignedCurrency(value);

  const content = (
    <>
      <span aria-hidden>{TREND_ARROW[trend]}</span>
      <span className="sr-only">{TREND_WORD[trend]} </span>
      {magnitude}
    </>
  );

  if (tone === "plain") {
    return (
      <span
        data-sensitive
        className={cn(
          "inline-flex items-center gap-1 font-medium whitespace-nowrap",
          size === "md" ? "text-14" : "text-13",
          TREND_TEXT[trend],
          className,
        )}
      >
        {content}
      </span>
    );
  }

  return (
    <Pill className={cn("font-medium", TREND_TEXT[trend], TREND_TINT[trend], className)}>
      <span data-sensitive className="inline-flex items-center gap-1">
        {content}
      </span>
    </Pill>
  );
}

/** Reexport para quem só precisa do valor monetário com sinal explícito. */
export function SignedCurrency({ value, className }: { value: MoneyInput; className?: string }) {
  const amount = typeof value === "string" ? Number(value) : value;
  const trend = trendOf(amount);

  return (
    <span
      data-sensitive
      className={cn("text-14 font-medium whitespace-nowrap", TREND_TEXT[trend], className)}
    >
      {formatSignedCurrency(value)}
    </span>
  );
}
