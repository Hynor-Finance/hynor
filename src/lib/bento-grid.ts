/**
 * Bento engine: free columns on a fixed canvas.
 *
 * The panel is one screen: `GRID_COLS` units wide by `GRID_ROWS` rows tall.
 * It is split into up to `MAX_COLUMNS` columns, and each column is a stack of
 * cards. Two invariants hold after every operation, by construction:
 *
 * - the widths of the columns add up to the panel width;
 * - the heights of the cards in each column add up to the panel height.
 *
 * So there is never a hole and nothing ever grows past the screen. A card can
 * go to any column, at any position, or open a column of its own; the cards
 * around it grow or shrink to make room — never below their minimum and,
 * when another card can take the room, never above their maximum (past it a
 * card is mostly empty space).
 *
 * Pure functions, no React, so the node test runner covers them.
 */

export type Rect = { x: number; y: number; w: number; h: number };
export type Item = Rect & { id: string };
export type Layout = Item[];

export type Card = { id: string; h: number };
export type Column = { w: number; cards: Card[] };
export type Board = Column[];

/** Width of the panel in units. 20 keeps the mockup's 3 / 4 / 3 exact (6 / 8 / 6). */
export const GRID_COLS = 20;
/** Height of the panel in rows of 24px: the mockup's 863. */
export const GRID_ROWS = 36;
/** Rows are 24px; widgets declare their limits in px. */
export const NOMINAL_ROW = 24;
export const MAX_COLUMNS = 4;

/** Limits of one widget, in grid units. */
export type Limits = { minW: number; minH: number; maxH?: number };
export type LimitsOf = (id: string) => Limits;

const clone = (board: Board): Board =>
  board.map((column) => ({ w: column.w, cards: column.cards.map((card) => ({ ...card })) }));

export const columnMinW = (column: Column, limits: LimitsOf) =>
  Math.max(1, ...column.cards.map((card) => limits(card.id).minW));

/**
 * Makes a column's heights add up to the panel, one row at a time. Rows go to
 * the card furthest below its maximum and come from the card with the most
 * room above its minimum; `keep` is touched last. `false` when the minimums
 * alone do not fit.
 */
function fixHeights(column: Column, limits: LimitsOf, keep?: string): boolean {
  const cards = column.cards;
  if (!cards.length) return true;
  if (cards.reduce((sum, card) => sum + limits(card.id).minH, 0) > GRID_ROWS) return false;
  for (const card of cards) card.h = Math.max(limits(card.id).minH, Math.round(card.h));

  const room = (card: Card) => (limits(card.id).maxH ?? GRID_ROWS) - card.h;
  // A card past its maximum gives the excess back when another can take it:
  // past the maximum a card is mostly empty space.
  for (const card of cards) {
    if (room(card) >= 0) continue;
    const takers = cards.filter((other) => other !== card && room(other) > 0);
    const capacity = takers.reduce((sum, other) => sum + room(other), 0);
    card.h -= Math.min(-room(card), capacity);
  }

  let diff = GRID_ROWS - cards.reduce((sum, card) => sum + card.h, 0);
  const others = cards.filter((card) => card.id !== keep);
  const pool = others.length ? others : cards;
  while (diff > 0) {
    const under = pool.filter((card) => room(card) > 0);
    // Past every maximum, a roomy card still beats a hole.
    const target = (under.length ? under : pool).reduce((best, card) => (room(card) > room(best) ? card : best));
    target.h += 1;
    diff -= 1;
  }
  const slack = (card: Card) => card.h - limits(card.id).minH;
  while (diff < 0) {
    const candidates = others.filter((card) => slack(card) > 0);
    const source = candidates.length ? candidates : cards.filter((card) => slack(card) > 0);
    if (!source.length) return false;
    const target = source.reduce((best, card) => (slack(card) > slack(best) ? card : best));
    target.h -= 1;
    diff += 1;
  }
  return true;
}

/** Same for the column widths; `keep` is the index of the column touched last. */
function fixWidths(board: Board, limits: LimitsOf, keep?: number): boolean {
  if (!board.length) return true;
  const mins = board.map((column) => columnMinW(column, limits));
  if (mins.reduce((sum, min) => sum + min, 0) > GRID_COLS) return false;
  board.forEach((column, index) => (column.w = Math.max(mins[index]!, Math.round(column.w))));

  let diff = GRID_COLS - board.reduce((sum, column) => sum + column.w, 0);
  const indexes = board.map((_, index) => index);
  const others = indexes.filter((index) => index !== keep);
  const pool = others.length ? others : indexes;
  while (diff > 0) {
    // The narrowest column grows first: a wide column is rarely what is missing.
    const target = pool.reduce((best, index) => (board[index]!.w < board[best]!.w ? index : best));
    board[target]!.w += 1;
    diff -= 1;
  }
  const slack = (index: number) => board[index]!.w - mins[index]!;
  while (diff < 0) {
    const candidates = others.filter((index) => slack(index) > 0);
    const source = candidates.length ? candidates : indexes.filter((index) => slack(index) > 0);
    if (!source.length) return false;
    const target = source.reduce((best, index) => (slack(index) > slack(best) ? index : best));
    board[target]!.w -= 1;
    diff += 1;
  }
  return true;
}

/** Drops empty columns and restores both invariants. `null` when the minimums do not fit. */
export function normalize(board: Board, limits: LimitsOf, keep?: string): Board | null {
  const next = clone(board).filter((column) => column.cards.length);
  if (next.length > MAX_COLUMNS) return null;
  for (const column of next) if (!fixHeights(column, limits, keep)) return null;
  const keepColumn = keep === undefined ? -1 : next.findIndex((column) => column.cards.some((card) => card.id === keep));
  return fixWidths(next, limits, keepColumn >= 0 ? keepColumn : undefined) ? next : null;
}

export function locate(board: Board, id: string): { column: number; index: number } | null {
  for (let column = 0; column < board.length; column++) {
    const index = board[column]!.cards.findIndex((card) => card.id === id);
    if (index >= 0) return { column, index };
  }
  return null;
}

/** The board as rectangles on the canvas, for rendering and hit-testing. */
export function toLayout(board: Board): Layout {
  const out: Layout = [];
  let x = 0;
  for (const column of board) {
    let y = 0;
    for (const card of column.cards) {
      out.push({ id: card.id, x, y, w: column.w, h: card.h });
      y += card.h;
    }
    x += column.w;
  }
  return out;
}

/** Takes a card out; the cards of its column take the room, or the column goes. */
export function removeCard(board: Board, id: string, limits: LimitsOf): Board | null {
  const next = clone(board);
  for (const column of next) column.cards = column.cards.filter((card) => card.id !== id);
  return normalize(next, limits);
}

/**
 * Where a dragged card goes: into column `column` before the card at `index`,
 * or into a new column opened at position `insert` (0 = far left).
 */
export type Destination = { column: number; index: number } | { insert: number };

/** Puts a card into a board that does not have it; it keeps its height if the column can afford it. */
export function insertCard(board: Board, card: Card, to: Destination, limits: LimitsOf): Board | null {
  const next = clone(board);
  if ("insert" in to) {
    if (next.length >= MAX_COLUMNS) return null;
    const w = Math.max(limits(card.id).minW, Math.round(GRID_COLS / (next.length + 1)));
    next.splice(Math.max(0, Math.min(to.insert, next.length)), 0, { w, cards: [{ id: card.id, h: GRID_ROWS }] });
  } else {
    const column = next[to.column];
    if (!column) return null;
    column.cards.splice(Math.max(0, Math.min(to.index, column.cards.length)), 0, { id: card.id, h: card.h });
  }
  return normalize(next, limits, card.id);
}

/** Moves a card: out of where it is, into `to` as seen on the board without it. */
export function moveCard(board: Board, id: string, to: Destination, limits: LimitsOf): Board | null {
  const at = locate(board, id);
  if (!at) return null;
  const card = board[at.column]!.cards[at.index]!;
  const without = removeCard(board, id, limits);
  return without && insertCard(without, card, to, limits);
}

/** Which edges a card's resize handle moves: the shared ones. */
export function handleEdges(board: Board, id: string): { side: "left" | "right" | null; edge: "top" | "bottom" | null } {
  const at = locate(board, id);
  if (!at) return { side: null, edge: null };
  const cards = board[at.column]!.cards;
  return {
    side: board[at.column + 1] ? "right" : board[at.column - 1] ? "left" : null,
    edge: cards[at.index + 1] ? "bottom" : cards[at.index - 1] ? "top" : null,
  };
}

/**
 * Resizes a card by moving its shared edges, `dx` / `dy` in units of the
 * pointer's movement. Width belongs to the column and is traded with the
 * column on the handle's side; height is traded with the card on the
 * handle's side. Stops at whichever limit comes first, so the result is
 * always valid.
 */
export function resizeCard(board: Board, id: string, dx: number, dy: number, limits: LimitsOf): Board {
  const at = locate(board, id);
  if (!at) return board;
  const next = clone(board);
  const { side, edge } = handleEdges(next, id);

  const column = next[at.column]!;
  if (side && dx) {
    const neighbor = next[at.column + (side === "right" ? 1 : -1)]!;
    const delta = side === "right" ? dx : -dx;
    const grow = Math.max(-(column.w - columnMinW(column, limits)), Math.min(delta, neighbor.w - columnMinW(neighbor, limits)));
    column.w += grow;
    neighbor.w -= grow;
  }

  if (edge && dy) {
    const card = column.cards[at.index]!;
    const other = column.cards[at.index + (edge === "bottom" ? 1 : -1)]!;
    const delta = edge === "bottom" ? dy : -dy;
    const room = Math.max(0, (limits(card.id).maxH ?? GRID_ROWS) - card.h);
    const grow = Math.max(-(card.h - limits(card.id).minH), Math.min(delta, other.h - limits(other.id).minH, room));
    card.h += grow;
    other.h -= grow;
  }
  return next;
}

/**
 * Builds the board to render from what was saved.
 *
 * Unknown ids go, repeated ids keep their first place, and a widget the save
 * does not know (new in this version) joins its default column. Hidden
 * widgets are left out of the result, not out of the save, so they come back
 * to the same place. A column whose cards no longer fit hands its last card
 * to the column with the most room, or opens a new one; if nothing works the
 * defaults win, and `null` means not even they fit these limits.
 */
export function resolveBoard(
  saved: Board | null | undefined,
  ids: readonly string[],
  hidden: readonly string[],
  defaults: Board,
  limits: LimitsOf,
): Board | null {
  const known = new Set(ids);
  const seen = new Set<string>();
  const board: Board = (saved?.length ? clone(saved) : clone(defaults)).map((column) => ({
    w: column.w,
    cards: column.cards.filter((card) => {
      if (!known.has(card.id) || seen.has(card.id)) return false;
      seen.add(card.id);
      return true;
    }),
  }));

  for (const id of ids) {
    if (seen.has(id)) continue;
    const home = locate(defaults, id);
    const column = board[Math.min(home?.column ?? board.length - 1, board.length - 1)];
    const h = home ? defaults[home.column]!.cards[home.index]!.h : 10;
    if (column) column.cards.push({ id, h });
    else board.push({ w: GRID_COLS, cards: [{ id, h: GRID_ROWS }] });
  }

  const visible = board.map((column) => ({ w: column.w, cards: column.cards.filter((card) => !hidden.includes(card.id)) }));
  const load = (column: Column) => column.cards.reduce((sum, card) => sum + limits(card.id).minH, 0);
  for (let guard = 0; guard < 20; guard++) {
    const result = normalize(visible, limits);
    if (result) return result;
    const over = visible.findIndex((column) => load(column) > GRID_ROWS);
    if (over < 0) break;
    const card = visible[over]!.cards.pop()!;
    const roomiest = visible
      .map((column, index) => ({ index, free: GRID_ROWS - load(column) }))
      .filter((entry) => entry.index !== over && entry.free >= limits(card.id).minH)
      .sort((a, b) => b.free - a.free)[0];
    if (roomiest) visible[roomiest.index]!.cards.push(card);
    else if (visible.filter((column) => column.cards.length).length < MAX_COLUMNS)
      visible.push({ w: limits(card.id).minW, cards: [card] });
    else break;
  }

  return saved?.length ? resolveBoard(null, ids, hidden, defaults, limits) : null;
}

/**
 * What to save after the user changed the visible board: the hidden cards go
 * back where they were in the full board, so they return to the same place.
 */
export function withHidden(visible: Board, full: Board | null | undefined, hidden: readonly string[]): Board {
  const next = clone(visible);
  if (!full?.length) return next;
  full.forEach((column, index) => {
    column.cards.forEach((card, position) => {
      if (!hidden.includes(card.id) || locate(next, card.id)) return;
      const target = next[Math.min(index, next.length - 1)];
      if (target) target.cards.splice(Math.min(position, target.cards.length), 0, { ...card });
    });
  });
  return next;
}

/**
 * Two cards trade places, each taking the other's height. What a move falls
 * back to when the column under the pointer has no room for one more card.
 */
export function swapCards(board: Board, a: string, b: string, limits: LimitsOf): Board | null {
  const first = locate(board, a);
  const second = locate(board, b);
  if (!first || !second || a === b) return null;
  const next = clone(board);
  const cardA = next[first.column]!.cards[first.index]!;
  const cardB = next[second.column]!.cards[second.index]!;
  next[first.column]!.cards[first.index] = { id: b, h: cardA.h };
  next[second.column]!.cards[second.index] = { id: a, h: cardB.h };
  return normalize(next, limits);
}
