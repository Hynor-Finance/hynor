import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  GRID_COLS,
  GRID_ROWS,
  insertCard,
  moveCard,
  normalize,
  removeCard,
  resizeCard,
  resolveBoard,
  swapCards,
  toLayout,
  withHidden,
  type Board,
} from "./bento-grid.ts";

const limits = (id: string) =>
  id === "big" ? { minW: 6, minH: 20 } : { minW: 4, minH: 6, maxH: id === "small" ? 10 : undefined };

/** Both invariants, and no overlap: widths add up to the panel, every column to its height. */
const valid = (board: Board | null): Board => {
  assert.ok(board, "refused");
  assert.equal(board.reduce((sum, column) => sum + column.w, 0), GRID_COLS, "widths");
  for (const column of board) assert.equal(column.cards.reduce((sum, card) => sum + card.h, 0), GRID_ROWS, "heights");
  const layout = toLayout(board);
  for (const a of layout)
    for (const b of layout)
      if (a.id !== b.id)
        assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${a.id} x ${b.id}`);
  return board;
};

const at = (board: Board, id: string) => toLayout(board).find((item) => item.id === id)!;

// Left: a over b. Right: c alone.
const BASE: Board = [
  { w: 10, cards: [{ id: "a", h: 18 }, { id: "b", h: 18 }] },
  { w: 10, cards: [{ id: "c", h: 36 }] },
];

describe("normalize", () => {
  it("restores both invariants", () => {
    valid(normalize([{ w: 3, cards: [{ id: "a", h: 3 }] }, { w: 3, cards: [{ id: "b", h: 50 }] }], limits));
  });

  it("drops empty columns", () => {
    assert.equal(valid(normalize([{ w: 10, cards: [] }, { w: 10, cards: [{ id: "a", h: 36 }] }], limits)).length, 1);
  });

  it("refuses when the minimums do not fit", () => {
    assert.equal(normalize([{ w: 20, cards: [{ id: "big", h: 20 }, { id: "x", h: 6 }, { id: "y", h: 6 }, { id: "z", h: 6 }] }], limits), null);
  });

  it("gives the extra room to the card below its maximum", () => {
    const out = valid(normalize([{ w: 20, cards: [{ id: "small", h: 8 }, { id: "a", h: 8 }] }], limits));
    assert.ok(at(out, "small").h <= 10);
  });
  it("a card past its maximum gives the excess to one that can grow", () => {
    const out = valid(normalize([{ w: 20, cards: [{ id: "a", h: 20 }, { id: "small", h: 16 }] }], limits));
    assert.deepEqual([at(out, "small").h, at(out, "a").h], [10, 26]);
  });
});

describe("move", () => {
  it("into another column: it makes room, and the old column closes the gap", () => {
    const out = valid(moveCard(BASE, "a", { column: 1, index: 0 }, limits));
    assert.deepEqual([at(out, "a").x, at(out, "a").y], [10, 0]);
    assert.equal(at(out, "b").h, GRID_ROWS);
  });

  it("below its neighbor in the same column", () => {
    const out = valid(moveCard(BASE, "a", { column: 0, index: 1 }, limits));
    assert.equal(at(out, "b").y, 0);
    assert.ok(at(out, "a").y > 0);
  });

  it("into a new column of its own", () => {
    const out = valid(moveCard(BASE, "c", { insert: 0 }, limits));
    assert.equal(at(out, "c").x, 0);
    assert.equal(at(out, "c").h, GRID_ROWS);
  });

  it("refuses when the column cannot hold it", () => {
    const tall = (id: string) => (id === "a" ? { minW: 4, minH: 26 } : limits(id));
    const board: Board = [
      { w: 10, cards: [{ id: "a", h: 36 }] },
      { w: 10, cards: [{ id: "b", h: 18 }, { id: "c", h: 18 }] },
    ];
    assert.equal(moveCard(valid(board), "a", { column: 1, index: 0 }, tall), null);
  });

  it("removing the last card of a column gives its width to the others", () => {
    const out = valid(removeCard(BASE, "c", limits));
    assert.equal(out.length, 1);
    assert.equal(out[0]!.w, GRID_COLS);
  });

  it("insert keeps the card's height when the column affords it", () => {
    const without = valid(removeCard(BASE, "a", limits));
    const out = valid(insertCard(without, { id: "a", h: 12 }, { column: 1, index: 1 }, limits));
    assert.equal(at(out, "a").h, 12);
  });
});

describe("swap", () => {
  it("trades places and heights", () => {
    const out = valid(swapCards(BASE, "a", "c", limits));
    assert.deepEqual([at(out, "c").x, at(out, "c").h, at(out, "a").x, at(out, "a").h], [0, 18, 10, 36]);
  });

  it("refuses when a card does not fit the other's column", () => {
    const board: Board = [
      { w: 10, cards: [{ id: "big", h: 36 }] },
      { w: 10, cards: [{ id: "b", h: 18 }, { id: "c", h: 18 }] },
    ];
    const tall = (id: string) => (id === "big" ? { minW: 4, minH: 32 } : limits(id));
    assert.equal(swapCards(board, "big", "b", tall), null);
  });
});

describe("resize", () => {
  it("trades width with the column beside", () => {
    assert.equal(valid(resizeCard(BASE, "a", 3, 0, limits))[0]!.w, 13);
  });

  it("trades height with the card below, and stops at its minimum", () => {
    assert.equal(at(valid(resizeCard(BASE, "a", 0, 100, limits)), "b").h, 6);
  });

  it("the last column's handle is on its left edge", () => {
    assert.equal(valid(resizeCard(BASE, "c", -2, 0, limits))[1]!.w, 12);
  });

  it("never past the maximum", () => {
    const board: Board = [{ w: 20, cards: [{ id: "small", h: 8 }, { id: "a", h: 28 }] }];
    assert.equal(at(valid(resizeCard(board, "small", 0, 20, limits)), "small").h, 10);
  });
});

describe("resolveBoard", () => {
  const ids = ["a", "b", "c"];

  it("falls back to the defaults", () => {
    assert.deepEqual(valid(resolveBoard(null, ids, [], BASE, limits)), BASE);
  });

  it("leaves hidden cards out, and their room to the others", () => {
    assert.equal(at(valid(resolveBoard(BASE, ids, ["b"], BASE, limits)), "a").h, GRID_ROWS);
  });

  it("adds a widget the save does not know to its default column", () => {
    const out = valid(resolveBoard([{ w: 20, cards: [{ id: "a", h: 36 }] }], ids, [], BASE, limits));
    assert.ok(at(out, "b") && at(out, "c"));
  });

  it("an overfull column hands a card to another", () => {
    const tight = () => ({ minW: 4, minH: 14 });
    const saved: Board = [{ w: 20, cards: [{ id: "a", h: 12 }, { id: "b", h: 12 }, { id: "c", h: 12 }] }];
    assert.ok(valid(resolveBoard(saved, ids, [], BASE, tight)).length >= 2);
  });

  it("hidden cards come back to where they were", () => {
    const visible = valid(resolveBoard(BASE, ids, ["a"], BASE, limits));
    const back = valid(resolveBoard(withHidden(visible, BASE, ["a"]), ids, [], BASE, limits));
    assert.deepEqual([at(back, "a").x, at(back, "a").y], [0, 0]);
  });
});
