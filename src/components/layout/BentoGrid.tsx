"use client";

import { Check, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { GridSlot } from "@/components/layout/GridSlot";
import { ResizeHandle } from "@/components/layout/ResizeHandle";
import { InvestConferenceCard } from "@/components/investimentos/conferencia";
import { MarketHighlights } from "@/components/widgets/MarketHighlights";
import { MarketSentiment } from "@/components/widgets/MarketSentiment";
import { PortfolioCard } from "@/components/widgets/PortfolioCard";
import { PortfolioPerformance } from "@/components/widgets/PortfolioPerformance";
import { TradingActivity } from "@/components/widgets/TradingActivity";
import { QuickActions } from "@/components/widgets/QuickActions";
import { RecentActivity } from "@/components/widgets/RecentActivity";
import { Card } from "@/components/ui/Card";
import {
  GRID_COLS,
  MAX_COLUMNS,
  GRID_ROWS,
  NOMINAL_ROW,
  handleEdges,
  insertCard,
  locate,
  normalize,
  removeCard,
  resizeCard,
  resolveBoard,
  swapCards,
  toLayout,
  withHidden,
  type Board,
  type Card as BoardCard,
  type Destination,
  type Layout,
  type Limits,
} from "@/lib/bento-grid";
import { cn } from "@/lib/cn";
import { cardOf, checkFit } from "@/lib/fit-check";
import { useLayoutStore } from "@/stores/layout-store";

/**
 * Bento grid, free columns.
 *
 * The panel is one screen, 20 units by 36 rows of 24px, split into up to four
 * columns of stacked cards (`bento-grid.ts`). The user drags a card to any
 * column, at any position, or to the edge of a column to open a new one; the
 * cards around it grow or shrink to make room, so there is never a hole and
 * nothing grows past the screen. The corner handle moves the edges the card
 * shares with its neighbors. The default layout is the mockup: columns of
 * 6 / 8 / 6 (its 3 / 4 / 3).
 *
 * Every step of a gesture is checked against the real content
 * (`fit-check.ts`): a step that would put text over text or push a button out
 * of its card is undone before it is painted, so the gesture stops there.
 *
 * Below `lg` the grid is a plain stack, in the order the cards read on the
 * desktop column by column — positions only exist on the desktop.
 */

/** Smallest card, in px, when the widget says nothing. */
const MIN_HEIGHT = 140;
/** Narrowest card, in tenths of the panel (the old column unit). */
const MIN_SPAN = 2;

type WidgetEntry = {
  id: string;
  title: string;
  /** Widget real. Ausente = ainda é placeholder. */
  render?: React.ComponentType<{ className?: string }>;
  /** Texto do placeholder, para as posições ainda não implementadas. */
  note?: string;
  /** Smallest height the content fits in, in px. Default: `MIN_HEIGHT`. */
  minHeight?: number;
  /** Narrowest width, in tenths of the panel. Default: `MIN_SPAN`. */
  minSpan?: number;
  /**
   * Tallest the card is worth: past this it is mostly empty space. Absent =
   * no limit (the charts stretch to any size). Only room that no other card
   * of the column can take makes a card go past it.
   */
  maxHeight?: number;
};

/** The widgets, in default order: the eight slots of `SLOTS` follow it. */
export const CATALOG: WidgetEntry[] = [
  { id: "portfolio", title: "Meu portfólio", render: PortfolioCard, minHeight: 380, minSpan: 3 },
  {
    id: "recent-activity",
    title: "Últimas atividades",
    render: RecentActivity,
    minHeight: 220,
    maxHeight: 560,
  },
  // 250px of height and 3 tenths of width keep the arc at least 250px wide,
  // the size whose hollow still holds the sentence.
  {
    id: "sentiment",
    title: "Sentimento do mercado",
    render: MarketSentiment,
    minHeight: 250,
    minSpan: 3,
    maxHeight: 520,
  },
  {
    id: "performance",
    title: "Performance da carteira",
    render: PortfolioPerformance,
    minHeight: 220,
    minSpan: 3,
  },
  // No lugar do antigo "Proteja seu patrimônio", que era só um enfeite.
  // A conferência dos proventos (REV05 p. 19): previsto, conferido no extrato e o que falta.
  { id: "dividends", title: "Conferência", render: InvestConferenceCard, minHeight: 240, maxHeight: 560 },
  {
    id: "trading-activity",
    title: "Atividade de negociação",
    render: TradingActivity,
    minHeight: 200,
    maxHeight: 420,
  },
  { id: "quick-actions", title: "Ações rápidas", render: QuickActions, minHeight: 190, maxHeight: 260 },
  {
    id: "market-highlights",
    title: "Destaques do mercado",
    render: MarketHighlights,
    minHeight: 210,
    minSpan: 3,
    maxHeight: 420,
  },
];

function PlaceholderCard({
  title,
  note,
  className,
}: {
  title: string;
  note?: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 font-medium">{title}</h2>
      <p className="text-13 text-text-muted mt-1">{note}</p>
    </Card>
  );
}

const CATALOG_IDS = CATALOG.map((widget) => widget.id);

/**
 * The mockup. Left and center split the height 14 / 12 / 10 (its 328 / 268 /
 * 219) so their cards line up in rows; the right column splits 23 / 13 (its
 * 526 : 299).
 */
const DEFAULT_BOARD: Board = [
  {
    w: 6,
    cards: [
      { id: "sentiment", h: 14 },
      { id: "dividends", h: 12 },
      { id: "quick-actions", h: 10 },
    ],
  },
  {
    w: 8,
    cards: [
      { id: "performance", h: 14 },
      { id: "trading-activity", h: 12 },
      { id: "market-highlights", h: 10 },
    ],
  },
  {
    w: 6,
    cards: [
      { id: "portfolio", h: 23 },
      { id: "recent-activity", h: 13 },
    ],
  },
];

/** Older versions saved only an order of the eight slots: slot `i` is in column `SLOT_COLUMN[i]`. */
const SLOT_COLUMN = [2, 2, 0, 1, 0, 1, 0, 1];

function fromOrder(order: readonly string[]): Board | null {
  if (!order.length) return null;
  const board: Board = DEFAULT_BOARD.map((column) => ({ w: column.w, cards: [] }));
  order.forEach((id, index) => {
    const column = SLOT_COLUMN[index];
    if (column === undefined) return;
    const cards = board[column]!.cards;
    cards.push({ id, h: DEFAULT_BOARD[column]!.cards[cards.length]?.h ?? 10 });
  });
  return board;
}

const LIMITS: Record<string, Limits> = Object.fromEntries(
  CATALOG.map((widget) => [
    widget.id,
    {
      minW: (widget.minSpan ?? MIN_SPAN) * (GRID_COLS / 10),
      minH: Math.ceil(((widget.minHeight ?? MIN_HEIGHT) + 16) / NOMINAL_ROW),
      maxH: widget.maxHeight ? Math.floor((widget.maxHeight + 16) / NOMINAL_ROW) : undefined,
    },
  ]),
);
const staticLimits = (id: string): Limits => LIMITS[id] ?? { minW: 4, minH: 6 };

/**
 * Rows each card turned out to need beyond its catalog minimum, measured on
 * the page (`fit-check.ts`): what a card needs depends on its data. Module
 * scope, so the window handlers and the engine read the same values; the
 * component re-resolves the board when it changes.
 */
const measuredMinH = new Map<string, number>();

const limitsOf = (id: string): Limits => {
  const base = staticLimits(id);
  const minH = Math.max(base.minH, measuredMinH.get(id) ?? 0);
  return { ...base, minH, maxH: base.maxH === undefined ? undefined : Math.max(base.maxH, minH) };
};

/** Phone order: the right column first (the portfolio leads), then left to right, top to bottom. */
function mobileRank(board: Board): Map<string, number> {
  const columns = board.length > 1 ? [board[board.length - 1]!, ...board.slice(0, -1)] : board;
  return new Map(columns.flatMap((column) => column.cards.map((card) => card.id)).map((id, index) => [id, index]));
}

/** The limits, with the rows a gesture found some cards need. */
const limitsWith =
  (extra: Map<string, number>) =>
  (id: string): Limits => {
    const base = limitsOf(id);
    const need = extra.get(id);
    if (need === undefined || need <= base.minH) return base;
    return { ...base, minH: need, maxH: base.maxH === undefined ? undefined : Math.max(base.maxH, need) };
  };

/** Height of the panel at full size: 36 rows of 24px. */
const PANEL_HEIGHT = GRID_ROWS * NOMINAL_ROW;
/** Smallest zoom on a short screen (1366×768 with browser bars): below it text gets too small, and the page scrolls. */
const MIN_SCALE = 0.65;

const isDesktop = () => window.matchMedia("(min-width: 64rem)").matches;

/** Where a card sits, as a destination on the board without it. */
function homeOf(board: Board, id: string): Destination {
  const at = locate(board, id)!;
  return board[at.column]!.cards.length > 1 ? { column: at.column, index: at.index } : { insert: at.column };
}

/**
 * The destination under the pointer, in grid units, on the board without the
 * dragged card: near the side of a column opens a new column there; anywhere
 * else in it, the slot between the cards above and below the pointer.
 */
function destinationAt(without: Board, px: number, py: number): Destination {
  if (!without.length) return { insert: 0 };
  const open = without.length < MAX_COLUMNS;
  let x = 0;
  for (let column = 0; column < without.length; column++) {
    const { w, cards } = without[column]!;
    if (px < x + w || column === without.length - 1) {
      const edge = Math.min(1.2, w * 0.2);
      if (open && px < x + edge) return { insert: column };
      if (open && px > x + w - edge) return { insert: column + 1 };
      let y = 0;
      let index = 0;
      for (const card of cards) {
        if (py > y + card.h / 2) index++;
        y += card.h;
      }
      return { column, index };
    }
    x += w;
  }
  return { insert: without.length };
}

type Gesture = {
  kind: "move" | "resize";
  id: string;
  base: Board;
  preview: Board;
  /** What the preview answers: a destination, or a resize delta. */
  key: string;
  /** Last preview in which every card's content fit. */
  good: { board: Board; key: string };
  /** A key that broke a card: the pointer must leave it before trying again. */
  rejected: string | null;
  /** Cards already broken when the gesture began: not this gesture's fault. */
  baseline: Set<string>;
  /** This render is the undo of a bad step: never undo the undo. */
  reverted: boolean;
  /** Move only: the destination under the pointer has no room; the card stays home. */
  blocked: boolean;
  /** Move only: rows a card turned out to need during this gesture. */
  extra: Map<string, number>;
  /** Move only: rounds of giving broken cards those rows, for this preview. */
  tries: number;
  /** Move only: trading places with the card under the pointer, if the insert does not fit. */
  fallback: { board: Board; key: string } | null;
  /** Move only: the board without the card, and the card. */
  without: Board | null;
  card: BoardCard;
  x: number;
  y: number;
  colW: number;
  rowH: number;
  left: number;
  top: number;
};

export function BentoGrid() {
  const hidden = useLayoutStore((state) => state.hidden);
  const setHidden = useLayoutStore((state) => state.setHidden);
  const columns = useLayoutStore((state) => state.columns);
  const order = useLayoutStore((state) => state.order);
  const setColumns = useLayoutStore((state) => state.setColumns);
  const resetSizes = useLayoutStore((state) => state.resetSizes);
  const editing = useLayoutStore((state) => state.editing);
  const setEditing = useLayoutStore((state) => state.setEditing);

  const gridRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());

  /** What was saved, hidden cards included; a layout from before the columns, mapped. */
  const source = useMemo<Board | null>(
    () => (columns?.length ? columns : fromOrder(order)),
    [columns, order],
  );

  const [measured, setMeasured] = useState(0);

  const board = useMemo(
    () =>
      resolveBoard(source, CATALOG_IDS, hidden, DEFAULT_BOARD, limitsOf) ??
      // The measured minimums leave no way to fit everything: the catalog
      // minimums, and as a last resort the default columns as they are.
      resolveBoard(source, CATALOG_IDS, hidden, DEFAULT_BOARD, staticLimits) ??
      DEFAULT_BOARD.map((column) => ({ w: column.w, cards: column.cards.filter((card) => !hidden.includes(card.id)) })).filter(
        (column) => column.cards.length,
      ),
    // `measured` re-resolves when a card turns out to need more room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, hidden, measured],
  );
  const layout = useMemo(() => toLayout(board), [board]);

  const latest = useRef({ board, source, hidden });
  useLayoutEffect(() => {
    latest.current = { board, source, hidden };
  });

  /** Gesture in progress. The ref is what the window handlers read; the state is what renders. */
  const gestureRef = useRef<Gesture | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  /** Pointer down on a card, not yet a drag (the first 8px). */
  const pending = useRef<{ id: string; x: number; y: number } | null>(null);
  const [label, setLabel] = useState<{ id: string; text: string } | null>(null);
  const labelTimer = useRef<number | undefined>(undefined);
  const [announcement, setAnnouncement] = useState("");

  const titleOf = (id: string) => CATALOG.find((widget) => widget.id === id)?.title ?? id;

  /**
   * Esc, or a click outside the card being edited and the toolbar, leaves the
   * mode. Another card's pencil stops its own click, so switching cards does
   * not come through here.
   */
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !gestureRef.current) setEditing(null);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (target.closest(`[data-bento-cell="${editing}"], [data-bento-toolbar]`)) return;
      setEditing(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [editing, setEditing]);

  useEffect(() => () => setEditing(null), [setEditing]);

  /**
   * Short screens. The panel is designed for 864px of height, and its cards
   * cannot shrink below their content. So when the window leaves less room
   * than that between the header and the dock, the whole panel scales down,
   * content included, with CSS `zoom` — like the browser's own zoom, but only
   * on the panel. Its width still fills the page: under `zoom` an auto width
   * is the container's.
   * Below `MIN_SCALE` text would be too small to read, and the page scrolls.
   */
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);
  useLayoutEffect(() => {
    scaleRef.current = scale;
  });
  useLayoutEffect(() => {
    const fit = () => {
      const grid = gridRef.current;
      if (!grid || !isDesktop()) return setScale(1);
      const main = grid.closest("main");
      const bottom = main ? parseFloat(getComputedStyle(main).paddingBottom) : 0;
      const top = grid.getBoundingClientRect().top + window.scrollY;
      const room = window.innerHeight - top - bottom;
      const next = Math.min(1, Math.max(MIN_SCALE, room / PANEL_HEIGHT));
      setScale(Math.round(next * 100) / 100);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  /** Grid unit sizes and origin in px, as on screen (zoom included), measured at the start of a gesture. */
  function units() {
    const grid = gridRef.current;
    if (!grid) return null;
    const box = grid.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    return { colW: box.width / GRID_COLS, rowH: box.height / GRID_ROWS, left: box.left, top: box.top };
  }

  function sizeText(source: Board, id: string, rowH: number) {
    const item = toLayout(source).find((entry) => entry.id === id);
    if (!item) return "";
    return `${Math.round((item.w / GRID_COLS) * 100)}% da largura · ${Math.round(item.h * rowH)} px`;
  }

  /**
   * Cards that change place slide to the new one instead of jumping (FLIP):
   * measure where each was and where it is, and animate the difference. The
   * card under the pointer is skipped — it already follows the pointer.
   */
  const shown = gesture ? toLayout(gesture.preview) : layout;
  const layoutKey = shown.map((item) => `${item.id}:${item.x},${item.y},${item.w},${item.h}`).join("|");
  const lastKey = useRef(layoutKey);
  const forceFlip = useRef(false);
  const lastRects = useRef(new Map<string, DOMRect>());

  useLayoutEffect(() => {
    const moved = lastKey.current !== layoutKey || forceFlip.current;
    lastKey.current = layoutKey;
    forceFlip.current = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const active = gestureRef.current;
    const rects = new Map<string, DOMRect>();

    cellRefs.current.forEach((cell, id) => {
      if (active?.kind === "move" && active.id === id) {
        const before = lastRects.current.get(id);
        if (before) rects.set(id, before);
        return;
      }
      if (moved) cell.getAnimations().forEach((animation) => animation.cancel());
      const rect = cell.getBoundingClientRect();
      rects.set(id, rect);

      const before = lastRects.current.get(id);
      if (!moved || still || !before || rect.width === 0) return;
      const dx = before.left - rect.left;
      const dy = before.top - rect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      cell.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
        duration: 300,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      });
    });

    lastRects.current = rects;
  });

  /** Ids of the cards whose content does not fit right now (desktop only). */
  function brokenCards(skip?: string): Set<string> {
    const out = new Set<string>();
    if (!isDesktop()) return out;
    cellRefs.current.forEach((cell, id) => {
      const card = id === skip ? null : cardOf(cell);
      if (card && checkFit(card, scaleRef.current).broken) out.add(id);
    });
    return out;
  }

  /**
   * The hitbox of the content. After every render of a gesture step, before
   * the browser paints it: if the step broke a card (text over text, a button
   * pushed out of its card), it is undone and the gesture stays at the last
   * step that worked — the user never sees the broken state.
   */
  useLayoutEffect(() => {
    const g = gestureRef.current;
    if (!g) return;
    const broken = brokenCards(g.kind === "move" ? g.id : undefined);
    const worse = [...broken].some((id) => !g.baseline.has(id));
    if (!worse || g.reverted) {
      // After an undo the state is the last good one by definition, even if a
      // widget that re-renders on its own (a chart) has not caught up yet.
      g.good = { board: g.preview, key: g.key };
      g.reverted = false;
      if (worse) g.baseline = new Set([...g.baseline, ...broken]);
      return;
    }

    if (g.kind === "move") {
      // First adapt: a card short of height gets the rows it needs from the
      // others in its column — what the catalog minimum guessed wrong.
      if (g.tries < 4) {
        const items = toLayout(g.preview);
        const extra = new Map(g.extra);
        let grew = false;
        broken.forEach((id) => {
          if (g.baseline.has(id)) return;
          const cell = cellRefs.current.get(id);
          const card = cell && cardOf(cell);
          const item = items.find((entry) => entry.id === id);
          if (!card || !item) return;
          const { needY } = checkFit(card, scaleRef.current);
          if (needY <= 0) return;
          extra.set(id, item.h + Math.max(1, Math.ceil(needY / g.rowH)));
          grew = true;
        });
        const fixed = grew ? normalize(g.preview, limitsWith(extra)) : null;
        if (fixed) {
          const next: Gesture = { ...g, extra, preview: fixed, tries: g.tries + 1 };
          gestureRef.current = next;
          setGesture(next);
          return;
        }
      }
      // Then trade places with the card under the pointer.
      if (g.fallback) {
        const next: Gesture = { ...g, preview: g.fallback.board, key: g.fallback.key, fallback: null, tries: 0 };
        gestureRef.current = next;
        setGesture(next);
        return;
      }
    }

    // A move goes back home, not to whatever slot the pointer crossed on the way.
    const next: Gesture =
      g.kind === "move"
        ? { ...g, preview: g.base, key: g.key, rejected: g.key, reverted: true, blocked: true }
        : { ...g, preview: g.good.board, key: g.good.key, rejected: g.key, reverted: true };
    gestureRef.current = next;
    setGesture(next);
    if (g.kind === "resize") setLabel({ id: g.id, text: sizeText(next.preview, g.id, g.rowH) });
    // Runs after each preview render; the revert is one more render, which
    // passes the check and stops here.
  }, [gesture]);

  /**
   * Outside a gesture — first load, data arriving, a widget shown again, the
   * window resized — a card that does not fit gets the rows it needs, and the
   * board is resolved again with that minimum. Checked after renders and on a
   * slow timer, because a widget's data arrives without this grid
   * re-rendering.
   */
  useEffect(() => {
    const check = () => {
      if (gestureRef.current || !isDesktop()) return;
      const size = units();
      if (!size) return;
      const items = toLayout(latest.current.board);
      let changed = false;
      cellRefs.current.forEach((cell, id) => {
        const card = cardOf(cell);
        const item = items.find((entry) => entry.id === id);
        if (!card || !item) return;
        const report = checkFit(card, scaleRef.current);
        // Visible in the DOM, for debugging and for the browser tests.
        cell.toggleAttribute("data-fit-broken", report.broken);
        if (!report.broken || report.needY <= 0) return;
        const need = item.h + Math.max(1, Math.ceil(report.needY / size.rowH));
        const before = measuredMinH.get(id);
        if (need <= (before ?? 0)) return;
        measuredMinH.set(id, need);
        // Only a minimum the panel can honor: if the cards together no longer
        // fit, raising this one would just throw the layout away.
        const { source: saved, hidden: off } = latest.current;
        if (resolveBoard(saved, CATALOG_IDS, off, DEFAULT_BOARD, limitsOf)) changed = true;
        else if (before === undefined) measuredMinH.delete(id);
        else measuredMinH.set(id, before);
      });
      if (changed) setMeasured((value) => value + 1);
    };
    const timer = window.setInterval(check, 1500);
    const frame = window.requestAnimationFrame(check);
    return () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(frame);
    };
  });

  function startGesture(kind: Gesture["kind"], id: string, x: number, y: number): boolean {
    const size = units();
    const base = latest.current.board;
    const at = locate(base, id);
    if (!size || !at) return false;
    const card = { ...base[at.column]!.cards[at.index]! };
    const key = kind === "move" ? JSON.stringify(homeOf(base, id)) : "0,0";
    const g: Gesture = {
      kind,
      id,
      base,
      preview: base,
      key,
      good: { board: base, key },
      rejected: null,
      baseline: brokenCards(),
      reverted: false,
      blocked: false,
      extra: new Map(),
      tries: 0,
      fallback: null,
      without: kind === "move" ? removeCard(base, id, limitsOf) : null,
      card,
      x,
      y,
      ...size,
    };
    gestureRef.current = g;
    setGesture(g);
    document.body.style.userSelect = "none";
    // The press that started the drag may have begun a text selection.
    window.getSelection()?.removeAllRanges();
    if (kind === "resize") setLabel({ id, text: sizeText(base, id, size.rowH) });
    return true;
  }

  function commit(next: Board, message: string) {
    const { source: saved, hidden: off } = latest.current;
    forceFlip.current = true;
    setColumns(withHidden(next, saved ?? DEFAULT_BOARD, off));
    setAnnouncement(message);
  }

  function placeText(next: Board, id: string) {
    const at = locate(next, id);
    return at ? `${titleOf(id)} na coluna ${at.column + 1}, posição ${at.index + 1}.` : "";
  }

  /** Pointer handlers live on the window: the gesture must survive leaving the card. */
  useEffect(() => {
    function onMove(event: PointerEvent) {
      const press = pending.current;
      if (press && !gestureRef.current) {
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 8) return;
        if (!startGesture("move", press.id, press.x, press.y)) return;
      }
      const g = gestureRef.current;
      if (!g) return;
      event.preventDefault();

      let key: string;
      let preview: Board | null;
      let fallback: Gesture["fallback"] = null;
      if (g.kind === "move") {
        const cell = cellRefs.current.get(g.id);
        if (cell) cell.style.translate = `${event.clientX - g.x}px ${event.clientY - g.y}px`;
        if (!g.without) return;
        const px = (event.clientX - g.left) / g.colW;
        const py = (event.clientY - g.top) / g.rowH;
        const to = destinationAt(g.without, px, py);
        // No room for one more card in that column: trade places with the
        // card under the pointer instead.
        const under = toLayout(g.base).find(
          (item) => item.id !== g.id && px >= item.x && px < item.x + item.w && py >= item.y && py < item.y + item.h,
        );
        const limits = limitsWith(g.extra);
        const inserted = insertCard(g.without, g.card, to, limits);
        const swapKey = under ? `swap:${under.id}` : null;
        const swapped = under ? swapCards(g.base, g.id, under.id, limits) : null;
        key = inserted || !swapKey ? JSON.stringify(to) : swapKey;
        if (key === g.key) return;
        if (key === JSON.stringify(homeOf(g.base, g.id))) preview = g.base;
        else if (key === g.rejected) preview = null;
        else preview = inserted ?? swapped;
        fallback = inserted && swapped && swapKey ? { board: swapped, key: swapKey } : null;
        if (!preview) {
          const next: Gesture = { ...g, key, preview: g.base, blocked: true };
          gestureRef.current = next;
          setGesture(next);
          return;
        }
      } else {
        const dx = Math.round((event.clientX - g.x) / g.colW);
        const dy = Math.round((event.clientY - g.y) / g.rowH);
        key = `${dx},${dy}`;
        if (key === g.key || key === g.rejected) return;
        preview = resizeCard(g.base, g.id, dx, dy, limitsOf);
      }
      // No room there: the last valid preview stays.
      if (!preview) return;
      if (g.kind === "resize") setLabel({ id: g.id, text: sizeText(preview, g.id, g.rowH) });
      const next: Gesture = { ...g, key, preview, reverted: false, blocked: false, tries: 0, fallback };
      gestureRef.current = next;
      setGesture(next);
    }

    function onUp() {
      pending.current = null;
      const g = gestureRef.current;
      if (!g) return;
      gestureRef.current = null;
      document.body.style.userSelect = "";

      const cell = cellRefs.current.get(g.id);
      if (g.kind === "move" && cell) {
        // Where the card was dropped, so it slides into its slot from there.
        lastRects.current.set(g.id, cell.getBoundingClientRect());
        cell.style.translate = "";
      }
      forceFlip.current = true;
      if (g.preview !== g.base) {
        // What the gesture learned about the cards' heights stays.
        g.extra.forEach((need, id) => measuredMinH.set(id, Math.max(need, measuredMinH.get(id) ?? 0)));
        commit(g.preview, placeText(g.preview, g.id));
      }
      else if (g.blocked) setAnnouncement(`Sem espaço para ${titleOf(g.id)} ali.`);
      setGesture(null);
      setLabel(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // The handlers read everything through refs; the store setter is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onCardPointerDown(event: React.PointerEvent, id: string) {
    if (event.button !== 0 || !isDesktop()) return;
    pending.current = { id, x: event.clientX, y: event.clientY };
  }

  function onHandlePointerDown(event: React.PointerEvent<HTMLButtonElement>, id: string) {
    // Otherwise the same press would also start a drag of the card.
    event.stopPropagation();
    event.preventDefault();
    startGesture("resize", id, event.clientX, event.clientY);
  }

  /** Arrows on the grip: up and down in the column, left and right to the next column. */
  function onGripKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, id: string) {
    const direction = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const)[
      event.key as "ArrowUp"
    ];
    if (!direction) return;
    event.preventDefault();
    const current = latest.current.board;
    const at = locate(current, id);
    const without = removeCard(current, id, limitsOf);
    if (!at || !without) return;
    const card = current[at.column]!.cards[at.index]!;
    // Alone in its column: taking it out closes the column.
    const alone = without.length < current.length;
    const right = alone ? at.column : at.column + 1;
    const to: Destination | null =
      direction === "up"
        ? alone || at.index === 0
          ? null
          : { column: at.column, index: at.index - 1 }
        : direction === "down"
          ? alone || at.index === current[at.column]!.cards.length - 1
            ? null
            : { column: at.column, index: at.index + 1 }
          : direction === "left"
            ? at.column > 0
              ? { column: at.column - 1, index: at.index }
              : alone
                ? null
                : { insert: 0 }
            : right < without.length
              ? { column: right, index: at.index }
              : alone
                ? null
                : { insert: without.length };
    if (!to) return;
    const next = insertCard(without, card, to, limitsOf);
    if (!next) {
      setAnnouncement(`Sem espaço para ${titleOf(id)} ali.`);
      return;
    }
    commit(next, placeText(next, id));
  }

  /** Arrows on the corner handle: one unit of width, or one row of height. */
  function onHandleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, id: string) {
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const)[
      event.key as "ArrowLeft"
    ];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const size = units();
    if (!size) return;
    const current = latest.current.board;
    const next = resizeCard(current, id, step[0], step[1], limitsOf);
    const text = sizeText(next, id, size.rowH);
    if (text === sizeText(current, id, size.rowH)) return;
    commit(next, text);
    setLabel({ id, text });
    window.clearTimeout(labelTimer.current);
    labelTimer.current = window.setTimeout(() => setLabel(null), 1200);
  }

  const rank = mobileRank(board);
  const moving = gesture?.kind === "move" ? gesture : null;
  const startRects: Layout = gesture ? toLayout(gesture.base) : layout;
  const target = moving ? shown.find((item) => item.id === moving.id) : undefined;

  if (!layout.length) {
    return (
      <div className="border-border rounded-card text-13 text-text-muted flex min-h-[320px] flex-col items-center justify-center gap-1 border border-dashed p-6 text-center">
        <p className="text-14 text-text font-medium">Seu painel está vazio</p>
        <p>Use “Adicionar widget”, no topo, para trazer os cards de volta.</p>
      </div>
    );
  }

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {/*
        The space between cards is each cell's padding, not `gap`: with rows
        of 24px, a 16px gap between every row would eat half the panel. The
        negative margin puts the outer edge back on the container.

        The canvas is fixed: 36 rows of 24px, the mockup's 863. The rows do
        not shrink with a short window — the cards' minimums are measured in
        them, and shrinking put text over text — so a short window scrolls a
        little instead.
      */}
      <div
        ref={gridRef}
        style={scale < 1 ? ({ zoom: scale } as React.CSSProperties) : undefined}
        className={cn(
          "gap-gutter grid grid-cols-1 sm:grid-cols-2",
          "lg:-m-[calc(var(--spacing-gutter)/2)] lg:gap-0",
          "lg:grid-cols-[repeat(20,minmax(0,1fr))]",
          "lg:[--row:24px]",
          "lg:grid-rows-[repeat(36,var(--row))]",
        )}
      >
        {layout.map((settled) => {
          const widget = CATALOG.find((entry) => entry.id === settled.id)!;
          const isMoving = moving?.id === widget.id;
          // The card under the pointer keeps its starting cell and follows the
          // pointer by `translate`; every other card shows the preview.
          const rect = isMoving
            ? (startRects.find((item) => item.id === widget.id) ?? settled)
            : (shown.find((item) => item.id === widget.id) ?? settled);

          return (
            <div
              key={widget.id}
              ref={(node) => {
                if (node) cellRefs.current.set(widget.id, node);
                else cellRefs.current.delete(widget.id);
              }}
              data-bento-cell={widget.id}
              style={
                {
                  "--gc": `${rect.x + 1} / span ${rect.w}`,
                  "--gr": `${rect.y + 1} / span ${rect.h}`,
                  "--cell-min": `${Math.min(widget.minHeight ?? MIN_HEIGHT, 280)}px`,
                  order: rank.get(widget.id),
                } as React.CSSProperties
              }
              className={cn(
                "min-w-0 max-lg:min-h-[var(--cell-min)]",
                "lg:[grid-column:var(--gc)] lg:[grid-row:var(--gr)] lg:p-[calc(var(--spacing-gutter)/2)]",
                isMoving && "relative z-30",
              )}
            >
              <GridSlot
                title={widget.title}
                onHide={() => setHidden(widget.id, true)}
                editing={editing === widget.id}
                onToggleEdit={() => setEditing(widget.id)}
                jiggleDelay={`${-(CATALOG_IDS.indexOf(widget.id) * 90)}ms`}
                dragging={isMoving}
                onPointerDown={(event) => onCardPointerDown(event, widget.id)}
                onGripKeyDown={(event) => onGripKeyDown(event, widget.id)}
                handle={
                  <ResizeHandle
                    title={widget.title}
                    placement={handleEdges(board, widget.id)}
                    label={label?.id === widget.id ? label.text : null}
                    active={gesture?.kind === "resize" && gesture.id === widget.id}
                    onPointerDown={(event) => onHandlePointerDown(event, widget.id)}
                    onKeyDown={(event) => onHandleKeyDown(event, widget.id)}
                  />
                }
              >
                {widget.render ? (
                  <widget.render className="h-full w-full" />
                ) : (
                  <PlaceholderCard title={widget.title} note={widget.note} className="h-full w-full" />
                )}
              </GridSlot>
            </div>
          );
        })}

        {/* Where the card lands if released now. */}
        {target && (
          <div
            aria-hidden
            style={
              {
                "--gc": `${target.x + 1} / span ${target.w}`,
                "--gr": `${target.y + 1} / span ${target.h}`,
              } as React.CSSProperties
            }
            className="pointer-events-none max-lg:hidden lg:[grid-column:var(--gc)] lg:[grid-row:var(--gr)] lg:p-[calc(var(--spacing-gutter)/2)]"
          >
            <div
              className={cn(
                "rounded-card text-13 grid h-full place-items-center border-2 border-dashed px-4 text-center font-medium",
                moving?.blocked ? "border-down/60 bg-down/5 text-down" : "border-up/60 bg-up/5 text-up",
              )}
            >
              {moving?.blocked ? "Sem espaço ali: volta para cá" : "Solte aqui"}
            </div>
          </div>
        )}
      </div>

      {editing && (
        <div
          data-bento-toolbar
          role="toolbar"
          aria-label="Edição do painel"
          className="shadow-dock bg-surface-dock border-border drop-in fixed bottom-32 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border py-2 ps-5 pe-2"
        >
          <p className="text-13 text-text-muted me-2 max-lg:hidden">
            <span className="text-text font-medium">{titleOf(editing)}</span> · arraste para mover, o canto
            para redimensionar
          </p>
          <button
            type="button"
            onClick={() => {
              forceFlip.current = true;
              resetSizes();
            }}
            className="text-13 border-border hover:border-focus press flex h-9 items-center gap-1.5 rounded-full border px-4 font-medium whitespace-nowrap"
          >
            <RotateCcw size={14} strokeWidth={2} aria-hidden />
            Layout original
          </button>
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="text-13 bg-text text-bg press flex h-9 items-center gap-1.5 rounded-full px-4 font-medium hover:opacity-90"
          >
            <Check size={14} strokeWidth={2.5} aria-hidden />
            Concluir
          </button>
        </div>
      )}
    </>
  );
}
