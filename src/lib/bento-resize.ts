/**
 * Regras de redimensionamento do painel.
 *
 * O painel e uma tela de tamanho fixo dividida em tres colunas. Redimensionar
 * nunca cria espaco nem buraco: o que um card ganha, o vizinho perde.
 *
 * - **Largura** e da coluna inteira, em unidades do grid (10 com as tres
 *   colunas visiveis). Todos os cards de uma coluna tem a mesma largura —
 *   e o que mantem o painel em colunas limpas. A coluna troca unidades com a
 *   vizinha do lado da alca, respeitando o minimo de cada uma.
 * - **Altura** e a divisa entre dois cards da mesma coluna. Mover a divisa
 *   cresce um e encolhe o outro; a coluna mantem a altura total.
 * - **Ima**: perto da divisa de uma coluna vizinha, a divisa gruda nela, e os
 *   cards voltam a alinhar em linha.
 *
 * Isolado de React para ser testado no runner do Node.
 */

export type Column = "left" | "center" | "right";

/** Ordem visual, da esquerda para a direita. */
export const COLUMNS: readonly Column[] = ["left", "center", "right"];

/** Nenhuma coluna fica mais estreita que isto, em unidades do grid. */
export const MIN_SPAN = 2;

/** Distancia, em px, em que a divisa gruda na da coluna vizinha. */
export const SNAP_RADIUS = 14;

/** Altura minima de qualquer card, em px, quando o widget nao diz outra. */
export const MIN_HEIGHT = 140;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Coluna com quem a largura e trocada: a visivel mais proxima, preferindo a
 * da direita. `null` quando ela e a unica visivel.
 */
export function neighborColumn(column: Column, visible: readonly Column[]): Column | null {
  const index = COLUMNS.indexOf(column);
  const right = COLUMNS.slice(index + 1).find((item) => visible.includes(item));
  if (right) return right;
  const left = [...COLUMNS.slice(0, index)].reverse().find((item) => visible.includes(item));
  return left ?? null;
}

/** Lado da alca de largura: o da coluna vizinha. */
export function handleSide(column: Column, neighbor: Column): "left" | "right" {
  return COLUMNS.indexOf(neighbor) > COLUMNS.indexOf(column) ? "right" : "left";
}

/**
 * Passa `delta` unidades da vizinha para a coluna (negativo devolve). A soma
 * do par nao muda, e nenhuma das duas fica abaixo do proprio minimo.
 */
export function shiftSpan(
  span: number,
  neighbor: number,
  delta: number,
  minSpan: number,
  minNeighbor: number,
): [number, number] {
  const total = span + neighbor;
  const next = clamp(Math.round(span + delta), minSpan, total - minNeighbor);
  return [next, total - next];
}

/**
 * Move a divisa entre dois cards empilhados. `delta` positivo desce a divisa:
 * o de cima cresce e o de baixo encolhe.
 *
 * `edge` e a posicao da divisa no inicio do gesto e `targets` as divisas das
 * colunas vizinhas, no mesmo referencial — e o que permite o ima.
 */
export function shiftDivider(
  above: number,
  below: number,
  delta: number,
  minAbove: number,
  minBelow: number,
  snap?: { edge: number; targets: readonly number[] },
): [number, number] {
  let moved = delta;

  if (snap) {
    const target = snap.targets.find((value) => Math.abs(snap.edge + delta - value) <= SNAP_RADIUS);
    if (target !== undefined) moved = target - snap.edge;
  }

  const total = above + below;
  const next = clamp(Math.round(above + moved), minAbove, total - minBelow);
  return [next, total - next];
}
