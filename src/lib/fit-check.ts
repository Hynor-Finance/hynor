/**
 * Does a widget's content still fit its card? Read from the DOM, after layout.
 *
 * The bento's limits in px are only a first guess: what a card needs depends
 * on its data (two asset classes or six), on the font, on the window. So the
 * panel checks the real thing after every step of a gesture and refuses the
 * step that breaks a card — the gesture stops at the last size that worked.
 *
 * A card is broken when:
 *
 * - something sticks out of it, or is cut by a box that hides overflow (a
 *   button pushed below the bottom edge, the last row of a list clipped);
 * - a line of text sticks out of the block that holds it — what happens when
 *   flex squeezes a block and its text runs over the next one;
 * - content inside a scroll container is fine: scrolling is how it fits.
 *   `data-fit-ignore` marks what is meant to bleed or be cut (see `SKIP`);
 * - an element marked `data-min-width` / `data-min-height` got smaller than it
 *   says it can be (the sentiment arc, whose hollow holds a sentence);
 * - two elements marked `data-no-overlap` touch.
 */

export type FitReport = {
  /** Px the content needs beyond the card's bottom edge. */
  needY: number;
  broken: boolean;
};

const TOLERANCE = 1.5;

/**
 * Skipped: what is meant to bleed or be cut, screen-reader text, and the
 * inside of a Recharts chart — it redraws itself to any size, but one frame
 * late (`ResizeObserver`), so right after a step it still has the old size
 * and would look like it sticks out. A chart's real limit is its card's
 * minimum height.
 */
const SKIP = "[data-fit-ignore], .sr-only, .recharts-wrapper";
const TEXT_TOLERANCE = 4;

function overflowOf(element: Element): "visible" | "scroll" | "clip" {
  const style = getComputedStyle(element);
  const values = [style.overflowX, style.overflowY];
  if (values.some((value) => value === "auto" || value === "scroll")) return "scroll";
  if (values.some((value) => value === "hidden" || value === "clip")) return "clip";
  return "visible";
}

/**
 * `scale` is the panel's zoom on a short screen: the DOM reports zoomed
 * sizes, and the `data-min-*` sizes are written unzoomed.
 */
export function checkFit(card: HTMLElement, scale = 1): FitReport {
  const box = card.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return { needY: 0, broken: false };

  let needY = 0;
  let broken = false;
  const flag = (excess: number) => {
    if (excess > TOLERANCE) {
      broken = true;
      needY = Math.max(needY, excess);
    }
  };

  /**
   * `bound` is the nearest box that clips: the card, or an `overflow: hidden`
   * inside it. Content cut by it is as broken as content sticking out. A
   * scroll container is the exception — scrolling is how it fits.
   */
  const visit = (parent: Element, bound: DOMRect) => {
    for (const child of Array.from(parent.children)) {
      if (child.matches(SKIP)) continue;
      const style = getComputedStyle(child);
      if (style.display === "none" || style.position === "fixed" || style.visibility === "hidden") continue;

      const rect = child.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        flag(rect.bottom - bound.bottom);
        flag(rect.right - bound.right);
        flag(bound.left - rect.left);
      }

      const overflow = overflowOf(child);
      if (overflow === "scroll") continue;

      visit(child, overflow === "clip" ? rect : bound);
    }
  };
  visit(card, box);

  /*
   * Text over text. Squeezed by its flex parent, a block keeps its lines,
   * which then run over the next block — its box looks fine, its text does
   * not. So every line of text must sit inside the nearest block that holds
   * it. A few px of slack: glyph boxes are taller than tight line heights.
   */
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    const parent = node.parentElement;
    if (!parent || parent.closest(`svg, ${SKIP}`)) continue;
    let block: Element | null = parent;
    let skip = false;
    for (let element: Element | null = parent; element && element !== card; element = element.parentElement) {
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") skip = true;
      if (overflowOf(element) === "scroll") skip = true;
    }
    if (skip) continue;
    while (block && block !== card && getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
    if (!block) continue;
    range.selectNodeContents(node);
    const text = range.getBoundingClientRect();
    const holder = block.getBoundingClientRect();
    if (text.width === 0 || text.height === 0) continue;
    const excess = Math.max(text.bottom - holder.bottom, holder.top - text.top);
    // Glyph boxes outgrow tight line heights in proportion to the font size.
    if (excess > Math.max(TEXT_TOLERANCE, text.height * 0.16)) {
      broken = true;
      needY = Math.max(needY, excess);
    }
  }
  for (const element of Array.from(card.querySelectorAll<HTMLElement>("[data-min-width], [data-min-height]"))) {
    const rect = element.getBoundingClientRect();
    const minWidth = Number(element.dataset.minWidth ?? 0);
    const minHeight = Number(element.dataset.minHeight ?? 0);
    if (rect.width + TOLERANCE < minWidth * scale || rect.height + TOLERANCE < minHeight * scale) broken = true;
  }

  const solid = Array.from(card.querySelectorAll("[data-no-overlap]")).map((element) => element.getBoundingClientRect());
  for (let i = 0; i < solid.length && !broken; i++)
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i]!;
      const b = solid[j]!;
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
        broken = true;
        break;
      }
    }

  return { needY, broken };
}

/** The card element of a bento cell: the widget's root, inside the slot. */
export function cardOf(cell: HTMLElement): HTMLElement | null {
  return cell.querySelector<HTMLElement>("[data-bento-content] > *");
}
