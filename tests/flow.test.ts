import { describe, expect, it } from 'vitest';
import { COST_PARTS, type Split, zeroParts } from '../src/domain/pnl';
import { layoutFlow, outletsEnd, type Point } from '../src/features/hundred/flowGeometry';

const size = { length: 1000, outletEnd: 300, thickness: 200, firstOutlet: 60, minSlot: 100 };
const ltr = ({ along, across }: Point) => [along, across] as const;
const solid = zeroParts();
const profit: Split = { parts: { discounts: 500, returns: 700, productCost: 4800, shipping: 1000, fees: 250, ads: 1250 }, kept: 1500 };
const loss: Split = { parts: { ...profit.parts, productCost: 8800 }, kept: -2500 };
const numbers = (path: string): number[] => path.match(/-?\d+\.\d+/g)?.map(Number) ?? [];

describe('layoutFlow', () => {
  it('gives each part its share of the band, the rest being kept', () => {
    const { kept, sales, shortfall } = layoutFlow(profit, solid, size, ltr);
    expect(kept?.size).toBeCloseTo(30);
    expect(sales).toEqual({ from: 0, size: 200 });
    expect(shortfall).toBeNull();
  });

  it('shows a loss as money from outside the sales, and never draws outside the figure', () => {
    const layout = layoutFlow(loss, solid, size, ltr);
    expect(layout.kept).toBeNull();
    expect(layout.shortfall?.size).toBeCloseTo(40);
    expect((layout.shortfall?.size ?? 0) + layout.sales.size).toBeCloseTo(200);
    for (const { path } of layout.strands) expect(numbers(path).every((n) => n >= -0.01)).toBe(true);
  });

  it('keeps labels apart and inside the length it asks for', () => {
    const { strands } = layoutFlow(profit, solid, size, ltr);
    strands.slice(1).forEach((strand, i) => expect(strand.labelAt - (strands[i]?.labelAt ?? 0)).toBeGreaterThanOrEqual(100));
    expect(outletsEnd(profit, size)).toBeGreaterThanOrEqual((strands.at(-1)?.labelAt ?? 0) + 100);
  });

  it('mirrors exactly for right to left', () => {
    const left = layoutFlow(profit, solid, size, ltr);
    const right = layoutFlow(profit, solid, size, ({ along, across }) => [1000 - along, across]);
    COST_PARTS.forEach((_, i) => {
      const a = numbers(left.strands[i]?.path ?? '');
      const b = numbers(right.strands[i]?.path ?? '');
      a.forEach((value, n) => expect(n % 2 === 0 ? 1000 - value : value).toBeCloseTo(b[n] ?? NaN, 1));
    });
  });

  it('marks only the assumed share, and draws nothing for a part at zero', () => {
    const { strands } = layoutFlow({ parts: { ...zeroParts(), fees: 4000 }, kept: 6000 }, { ...solid, fees: 0.5 }, size, ltr);
    const fees = strands.find(({ part }) => part === 'fees');
    expect(fees?.assumedPath).not.toBeNull();
    expect(strands.filter(({ path }) => path !== '')).toHaveLength(1);
    expect(strands.filter(({ assumedPath }) => assumedPath !== null)).toHaveLength(1);
  });
});
