/**
 * Formatacao de numeros e datas — ponto unico de mudanca.
 *
 * Nenhum componente chama `toLocaleString` direto: a fase 2 troca a origem dos
 * dados e precisa de um so lugar para ajustar.
 */

/**
 * Entrada monetaria. `string` e o formato que o driver do Postgres devolve para
 * colunas `numeric`, preservando a precisao exata — e o que a API da fase 2 vai
 * mandar. `number` esta em reais, nao em centavos.
 *
 * Converter para `number` aqui e seguro porque formatar nao acumula erro: um
 * double representa exatamente qualquer valor com 2 casas ate ~90 trilhoes. O
 * que nao pode virar float e a ARITMETICA — ver regra 9 em CLAUDE.md.
 */
export type MoneyInput = number | string;

/** Mesmo `Decimal` de `types/domain`, repetido para nao acoplar formatacao a dominio. */
type Decimal = string;

export type Trend = "up" | "down" | "flat";

/**
 * Sinal de menos tipografico (U+2212), nao o hifen-menos do ASCII. Em Inter ele
 * tem a mesma largura dos digitos tabulares; o hifen e mais estreito e desalinha
 * a coluna de valores.
 */
const MINUS = "−";

/** Espaco fino inquebravel entre o simbolo e o numero. */
const NBSP = " ";

const LOCALE = "pt-BR";

/**
 * Abreviacoes de mes escritas a mao. `Intl` devolve "mai." com ponto final e em
 * minuscula, e o mockup usa "Mai" — capitalizado e sem ponto.
 */
const MONTHS_ABBR = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

function toNumber(value: MoneyInput): number {
  const parsed = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(parsed)) {
    throw new TypeError(`Valor monetário inválido: ${JSON.stringify(value)}`);
  }
  return parsed;
}

/** Troca o hifen-menos que o `Intl` produz pelo sinal tipografico. */
function withTypographicMinus(text: string): string {
  return text.replace(/-/g, MINUS);
}

// ---------------------------------------------------------------- monetario

const currencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * `"249196.00"` -> `24919600`. Centavos inteiros, para toda aritmetica
 * monetaria — ver regra 9. Formatar aceita float; **calcular, nunca**.
 */
export function toCents(value: MoneyInput): number {
  return Math.round(toNumber(value) * 100);
}

/**
 * O caminho inverso: texto digitado -> `Decimal`.
 *
 * `"1.234,56"` -> `"1234.56"` · `"32,15"` -> `"32.15"` · `"1.5"` -> `"1.5"`
 *
 * Ponto é ambíguo em pt-BR — separador de milhar em "1.500" e decimal em
 * "1.5". A regra: com vírgula presente, todo ponto é milhar; sem vírgula, só
 * é milhar se o texto inteiro tiver a forma de agrupamento. Devolve `null`
 * para o que não for número, em vez de `NaN` — quem chama precisa distinguir
 * "campo vazio" de "zero".
 */
export function parseAmount(text: string): Decimal | null {
  const trimmed = text.replace(/\s/g, "");
  if (trimmed === "") return null;

  const normalized = trimmed.includes(",")
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : // Um grupo de milhar nunca começa em zero: "0.002" é dois milésimos.
      /^[1-9]\d{0,2}(\.\d{3})+$/.test(trimmed)
      ? trimmed.replace(/\./g, "")
      : trimmed;

  return /^\d+(\.\d+)?$/.test(normalized) ? normalized : null;
}

/**
 * `quantidade × preço` em centavos, exato: `BigInt` sobre os dígitos, nunca
 * float. Arredonda meio centavo para longe do zero, como o `numeric` da API.
 */
export function multiplyToCents(quantity: Decimal, price: Decimal): bigint {
  const units = (value: Decimal): [bigint, number] => {
    const [whole = "0", fraction = ""] = value.split(".");
    return [BigInt(whole + fraction || "0"), fraction.length];
  };
  const [q, qScale] = units(quantity);
  const [p, pScale] = units(price);
  const scale = qScale + pScale;
  const product = q * p * 100n;
  if (scale === 0) return product;
  const divisor = 10n ** BigInt(scale);
  return (product * 2n + divisor) / (divisor * 2n);
}

/** Centavos inteiros (`bigint`) -> `Decimal` com duas casas. */
export function centsToDecimal(cents: bigint): Decimal {
  const negative = cents < 0n;
  const digits = (negative ? -cents : cents).toString().padStart(3, "0");
  return `${negative ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/**
 * Soma exata de decimais da API (até oito casas): `["0.16834338", "0.12491079"]`
 * → `"0.29325417"`. Em inteiros de 10⁻⁸ — somar provento em float erra a última casa.
 */
export function sumDecimals(values: Decimal[]): Decimal {
  const total = values.reduce((sum, value) => {
    const negative = value.trim().startsWith("-");
    const [whole = "0", fraction = ""] = value
      .trim()
      .replace(/^[-+]/, "")
      .split(".");
    const units =
      BigInt(whole || "0") * 100_000_000n +
      BigInt(fraction.padEnd(8, "0").slice(0, 8) || "0");
    return sum + (negative ? -units : units);
  }, 0n);
  const negative = total < 0n;
  const digits = (negative ? -total : total).toString().padStart(9, "0");
  const fraction = digits.slice(-8).replace(/0+$/, "");
  return `${negative ? "-" : ""}${digits.slice(0, -8)}${fraction ? `.${fraction}` : ""}`;
}

/**
 * Cotas que um valor compra a um preço: `"1000.00"` a `"45.685915"` →
 * `"21.88857452"`. Oito casas, arredondado — a precisão que a API guarda.
 * Em inteiros: nenhum float entre o valor digitado e a quantidade gravada.
 */
export function divideToQuantity(
  amount: Decimal,
  price: Decimal,
): Decimal | null {
  const units = (value: Decimal): [bigint, number] => {
    const [whole = "0", fraction = ""] = value.split(".");
    return [BigInt(whole + fraction || "0"), fraction.length];
  };
  const [a, aScale] = units(amount);
  const [p, pScale] = units(price);
  if (p === 0n) return null;
  // a / 10^aScale ÷ p / 10^pScale, at scale 8.
  const numerator = a * 10n ** BigInt(8 + pScale);
  const denominator = p * 10n ** BigInt(aScale);
  const q = (numerator * 2n + denominator) / (denominator * 2n);
  const digits = q.toString().padStart(9, "0");
  const fraction = digits.slice(-8).replace(/0+$/, "");
  return fraction ? `${digits.slice(0, -8)}.${fraction}` : digits.slice(0, -8);
}

/** `249196` -> `"R$ 249.196,00"` */
export function formatCurrency(value: MoneyInput): string {
  return withTypographicMinus(currencyFormatter.format(toNumber(value)));
}

/**
 * Valor por ação ou cota: `"0.0242425"` -> `"R$ 0,0242425"` · `"1.05610816"` -> `"R$ 1,06"`.
 *
 * Abaixo de R$ 1 o centavo esconde o que foi declarado — o JCP de R$ 0,0242425
 * viraria "R$ 0,02" e a conta da linha deixaria de fechar. Até oito casas — a
 * precisão que a API guarda —, sem zeros à direita além dos dois de praxe.
 */
export function formatPerShare(value: MoneyInput, currency = "BRL"): string {
  const amount = toNumber(value);
  if (Math.abs(amount) >= 1 && currency === "BRL") return formatCurrency(value);
  return withTypographicMinus(
    new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: Math.abs(amount) >= 1 ? 2 : 8,
    }).format(amount),
  );
}

/**
 * `1250` -> `"+R$ 1.250,00"` · `-980` -> `"−R$ 980,00"`
 *
 * O sinal vem antes do simbolo da moeda, como no mockup, e nao entre ele e o
 * numero. Zero nao recebe sinal.
 */
export function formatSignedCurrency(value: MoneyInput): string {
  const amount = toNumber(value);
  const formatted = currencyFormatter.format(Math.abs(amount));
  if (amount > 0) return `+${formatted}`;
  if (amount < 0) return `${MINUS}${formatted}`;
  return formatted;
}

// -------------------------------------------------------------- percentual

const percentFormatter = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Recebe pontos percentuais, nao fracao: `17.85` -> `"17,85%"`.
 *
 * Sem sinal, porque no mockup a seta direcional ja carrega a direcao. Use
 * `formatSignedPercent` onde a seta nao estiver presente.
 */
export function formatPercent(value: number): string {
  return `${withTypographicMinus(percentFormatter.format(Math.abs(value)))}%`;
}

/** `1.25` -> `"+1,25%"` · `-0.35` -> `"−0,35%"` */
export function formatSignedPercent(value: number): string {
  const magnitude = `${percentFormatter.format(Math.abs(value))}%`;
  if (value > 0) return `+${magnitude}`;
  if (value < 0) return `${MINUS}${magnitude}`;
  return magnitude;
}

/**
 * `30` -> `"30%"` — proporcoes da barra de alocacao.
 *
 * Inteiro por padrao, como no mockup. A carteira pede uma casa: com oito
 * posicoes, varias caem abaixo de 10% e "5%" contra "5%" nao distingue duas
 * linhas de tamanhos diferentes.
 */
export function formatShare(value: number, fractionDigits = 0): string {
  return `${new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)}%`;
}

// -------------------------------------------------------------------- indices

const pointsFormatter = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** `126102` -> `"126.102 pts"` */
export function formatPoints(value: number): string {
  return `${withTypographicMinus(pointsFormatter.format(value))}${NBSP}pts`;
}

/** Quantidades de ativo. Cripto exige 8 casas; acoes normalmente nao tem casas. */
export function formatQuantity(
  value: MoneyInput,
  maximumFractionDigits = 8,
): string {
  return withTypographicMinus(
    new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: 0,
      maximumFractionDigits,
    }).format(toNumber(value)),
  );
}

// -------------------------------------------------------------------- direcao

export function trendOf(value: number): Trend {
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "flat";
}

export const TREND_ARROW: Record<Trend, string> = {
  up: "↑",
  down: "↓",
  flat: "→",
};

/**
 * Rotulo acessivel para uma variacao.
 *
 * A seta e o sinal resolvem a regra de "cor nunca sozinha" para quem enxerga,
 * mas leitor de tela nao anuncia glifo de seta de forma confiavel — por isso a
 * direcao vai por extenso.
 */
export function describeVariation(
  value: number,
  unit: "percent" | "currency" = "percent",
): string {
  const direction = value > 0 ? "alta" : value < 0 ? "baixa" : "estável";
  const magnitude =
    unit === "percent"
      ? `${percentFormatter.format(Math.abs(value))} por cento`
      : currencyFormatter.format(Math.abs(toNumber(value)));

  if (value === 0) return `estável em ${magnitude}`;
  return `${direction} de ${magnitude}`;
}

// ----------------------------------------------------------------------- datas

type DateInput = Date | string | number;

export type DateFormatOptions = {
  /** Injetavel para teste. Padrao: agora. */
  now?: Date;
  /** Fuso de apresentacao. Padrao: o do dispositivo. */
  timeZone?: string;
};

function toDate(value: DateInput): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`Data inválida: ${JSON.stringify(value)}`);
  }
  return date;
}

type CalendarParts = {
  year: number;
  month: number;
  day: number;
  hour: string;
  minute: string;
};

/**
 * Quebra um instante nas partes do calendario **do fuso alvo**.
 *
 * E o passo que nao pode ser pulado: comparar "hoje" usando os campos UTC do
 * `Date` erra a virada do dia. 2026-08-14T02:00Z e dia 13 em São Paulo, entao
 * seria rotulado "Hoje" quando o usuario le "Ontem".
 */
function calendarParts(date: Date, timeZone?: string): CalendarParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    year: Number(lookup("year")),
    month: Number(lookup("month")),
    day: Number(lookup("day")),
    // `hour12: false` produz "24" a meia-noite em alguns runtimes.
    hour: lookup("hour") === "24" ? "00" : lookup("hour"),
    minute: lookup("minute"),
  };
}

/** Dias inteiros entre duas datas de calendario, ignorando horario. */
function dayDifference(a: CalendarParts, b: CalendarParts): number {
  const toUtcDay = (p: CalendarParts) => Date.UTC(p.year, p.month - 1, p.day);
  return Math.round((toUtcDay(b) - toUtcDay(a)) / 86_400_000);
}

/**
 * `"Hoje, 10:35"` · `"Ontem, 14:22"` · `"23 Mai, 16:45"`
 *
 * O instante chega em UTC e e convertido para o fuso do usuario **aqui**, na
 * camada de apresentacao — nunca no armazenamento.
 */
export function formatRelativeDateTime(
  value: DateInput,
  options: DateFormatOptions = {},
): string {
  const { now = new Date(), timeZone } = options;
  const target = calendarParts(toDate(value), timeZone);
  const today = calendarParts(now, timeZone);
  const time = `${target.hour}:${target.minute}`;
  const delta = dayDifference(target, today);

  if (delta === 0) return `Hoje, ${time}`;
  if (delta === 1) return `Ontem, ${time}`;

  return `${String(target.day).padStart(2, "0")} ${MONTHS_ABBR[target.month - 1]}, ${time}`;
}

/** `"12 Abr"` — rotulos do eixo X do grafico de performance. */
export function formatAxisDate(
  value: DateInput,
  options: DateFormatOptions = {},
): string {
  const parts = calendarParts(toDate(value), options.timeZone);
  return `${String(parts.day).padStart(2, "0")} ${MONTHS_ABBR[parts.month - 1]}`;
}

/** `"14:30"` — eixo X do gráfico de um dia, no fuso de quem olha. */
export function formatAxisTime(
  value: DateInput,
  options: DateFormatOptions = {},
): string {
  const parts = calendarParts(toDate(value), options.timeZone);
  return `${parts.hour}:${parts.minute}`;
}

/** `"Mai"` — abreviacoes sob o heatmap. */
export function formatMonthAbbr(
  value: DateInput,
  options: DateFormatOptions = {},
): string {
  return MONTHS_ABBR[calendarParts(toDate(value), options.timeZone).month - 1];
}

/** Data por extenso, para `aria-label` de celula do heatmap. */
export function describeDate(
  value: DateInput,
  options: DateFormatOptions = {},
): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: options.timeZone,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(toDate(value));
}
