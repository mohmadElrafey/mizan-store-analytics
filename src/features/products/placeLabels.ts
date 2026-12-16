import type { ProductResult } from '../../domain/analysis';

interface Dot {
  product: ProductResult;
  x: number;
  y: number;
  r: number;
}
export interface PlacedLabel {
  key: string;
  text: string;
  x: number;
  y: number;
  /** Which side of its circle, in reading direction. */
  side: 'start' | 'end';
}
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const LINE = 15;
const CHARACTER = 6.7;
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Names only the products worth naming: every loser first, then whoever makes the most money. A name that
 * would cover a circle, a line or another name is nudged, or left out if that does not help; the tooltip
 * and the table still carry it.
 */
export function placeLabels(dots: readonly Dot[], { width, rtl, limit, keepClear }: { width: number; rtl: boolean; limit: number; keepClear: readonly Box[] }): PlacedLabel[] {
  const ranked = [...dots].sort(
    (a, b) => Number(b.product.pnl.kept < 0) - Number(a.product.pnl.kept < 0) || b.r - a.r,
  );
  const circles = new Map(dots.map((dot) => [dot.product.key, { left: dot.x - dot.r, right: dot.x + dot.r, top: dot.y - dot.r, bottom: dot.y + dot.r }]));
  const taken: Box[] = [...keepClear];
  const placed: PlacedLabel[] = [];

  for (const { product, x, y, r } of ranked) {
    if (placed.length >= limit) break;
    const text = product.name.length > 26 ? `${product.name.slice(0, 25)}…` : product.name;
    const length = text.length * CHARACTER;
    const candidates = [0, LINE * 0.8, -LINE * 0.8].flatMap((shift) => (['start', 'end'] as const).map((side) => ({ side, shift })));
    for (const { side, shift } of candidates) {
      // "start": the text begins after the circle, reading away from it.
      const towardsRight = (side === 'start') !== rtl;
      const anchor = towardsRight ? x + r + 5 : x - r - 5;
      const box: Box = { left: towardsRight ? anchor : anchor - length, right: towardsRight ? anchor + length : anchor, top: y + shift - LINE / 2, bottom: y + shift + LINE / 2 };
      const inside = box.left >= 0 && box.right <= width;
      const free = [...circles].every(([key, circle]) => key === product.key || !overlaps(box, circle)) && !taken.some((other) => overlaps(box, other));
      if (!inside || !free) continue;
      taken.push(box);
      placed.push({ key: product.key, text, x: anchor, y: y + shift, side });
      break;
    }
  }
  return placed;
}
