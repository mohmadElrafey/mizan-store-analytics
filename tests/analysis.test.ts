import { describe, expect, it } from 'vitest';
import { analyse, trendFor } from '../src/domain/analysis';
import { type Assumptions, sampleAssumptions, sanitizeAssumptions } from '../src/domain/assumptions';
import { rangeLength } from '../src/domain/calendar';
import type { Dataset } from '../src/domain/dataset';
import { standoutCost } from '../src/domain/decisions';
import { buildLedger } from '../src/domain/ledger';
import { bucketsFor, type PeriodId, resolvePeriod } from '../src/domain/period';
import { COST_PARTS, emptyPnl, type Pnl, salesOf } from '../src/domain/pnl';
import { daysWithoutStock, stockLevel } from '../src/domain/stock';
import { breakEvenPriceChange, NO_CHANGE, simulate, unitsToMatchToday } from '../src/domain/whatif';
import { day, makeDataset, noCosts, randomOrders, reconciles, type TestOrder } from './helpers';

const run = (dataset: Dataset, period: PeriodId = 'all', assumptions: Assumptions = noCosts) =>
  analyse(dataset, buildLedger(dataset, assumptions), period, assumptions);

describe('periods', () => {
  const file = { from: day('2026-01-01'), to: day('2026-12-31') };

  it('count back from the last order and compare with the days just before', () => {
    const period = resolvePeriod('13w', file);
    expect(rangeLength(period.range)).toBe(91);
    expect(period.range.to).toBe(file.to);
    expect(period.previous?.to).toBe(period.range.from - 1);
    expect(period.previous && rangeLength(period.previous)).toBe(91);
  });

  it('offer no comparison when the file does not reach back far enough', () => {
    expect(resolvePeriod('13w', { from: file.to - 150, to: file.to }).previous).toBeNull();
    expect(resolvePeriod('all', file).previous).toBeNull();
  });

  it('fall back to the whole file when it is shorter than the period', () => {
    expect(resolvePeriod('26w', { from: file.to - 30, to: file.to }).id).toBe('all');
  });

  it('cut weeks from the end and flag partial months', () => {
    const weeks = bucketsFor({ from: 0, to: 15 }, 'week');
    expect(weeks.map(({ from, to, partial }) => [from, to, partial])).toEqual([[0, 1, true], [2, 8, false], [9, 15, false]]);
    const months = bucketsFor({ from: day('2026-01-15'), to: day('2026-03-31') }, 'month');
    expect(months.map(({ partial }) => partial)).toEqual([true, false, false]);
  });
});

describe('totals agree wherever they are shown', () => {
  it.each(['4w', '13w', 'all'] as const)('products, trend and total match for %s', (period) => {
    const result = run(makeDataset(randomOrders(11, 900)), period, sampleAssumptions('EGP'));
    const { pnl, orders } = result.current;
    const add = (read: (p: (typeof result.products)[number]) => number): number => result.products.reduce((sum, p) => sum + read(p), 0);
    expect(reconciles(pnl)).toBe(true);
    expect(add((p) => salesOf(p.pnl))).toBe(salesOf(pnl));
    expect(add((p) => p.pnl.kept)).toBe(pnl.kept);
    for (const part of COST_PARTS) expect(add((p) => p.pnl.parts[part])).toBe(pnl.parts[part]);
    expect(result.trend.points.reduce((sum, p) => sum + p.sales, 0)).toBe(salesOf(pnl));
    expect(result.trend.points.reduce((sum, p) => sum + p.kept, 0)).toBe(pnl.kept);
    expect(result.trend.points.reduce((sum, p) => sum + p.orders, 0)).toBe(orders);
  });

  it('the trend of one product sums to that product', () => {
    const dataset = makeDataset(randomOrders(12, 300));
    const ledger = buildLedger(dataset, noCosts);
    const { products } = analyse(dataset, ledger, 'all', noCosts);
    for (const { key, pnl } of products) {
      const { points } = trendFor(dataset, ledger, dataset.range, null, key);
      expect(points.reduce((sum, p) => sum + p.kept, 0)).toBe(pnl.kept);
    }
  });
});

describe('stock', () => {
  it('divides the shelf by the pace of the last four weeks, returns put back', () => {
    const end = day('2026-06-30');
    const orders: TestOrder[] = [
      { day: end - 60, lines: [{ product: 'A', value: 100, quantity: 500 }] },
      { day: end - 27, lines: [{ product: 'A', value: 100, quantity: 60 }] },
      { day: end, lines: [{ product: 'A', value: 100, quantity: 6, returned: 10 }] },
    ];
    const [product] = run(makeDataset(orders, { A: 12 }), '4w').products;
    expect(product?.stock?.perDay).toBe(2);
    expect(product?.stock?.coverDays).toBe(6);
  });

  it('never runs out when nothing sells, and is empty at zero', () => {
    const window = { from: 1, to: 28 };
    expect(stockLevel(40, 0, window).coverDays).toBeNull();
    expect(daysWithoutStock(stockLevel(40, 0, window), 14)).toBe(0);
    expect(daysWithoutStock(stockLevel(0, 28, window), 14)).toBe(14);
    expect(daysWithoutStock(stockLevel(100, 28, window), 14)).toBe(0);
  });

  it('does not divide a short file by 28 days', () => {
    const [product] = run(makeDataset([{ day: 20_500, lines: [{ product: 'A', value: 1, quantity: 5 }] }, { day: 20_509, lines: [{ product: 'A', value: 1, quantity: 5 }] }], { A: 10 })).products;
    expect(product?.stock?.perDay).toBe(1);
  });
});

/** Two pieces a day, with a campaign of seven days that starts on day 40. */
function campaign(unitsPerDay: number, discount: number, start = 40): TestOrder[] {
  return Array.from({ length: 70 }, (_, index) => {
    const active = index >= start && index < start + 7;
    const quantity = active ? unitsPerDay : 2;
    return {
      day: 20_500 + index,
      ...(active && { code: 'SALE', discount }),
      lines: [{ product: 'A', value: quantity * 10_000, quantity, unitCost: 6000 }],
    };
  });
}

describe('discount effect', () => {
  it('values the extra pieces at their usual profit', () => {
    const [effect] = run(makeDataset(campaign(5, 1000))).discounts;
    expect(effect).toMatchObject({ code: 'SALE', orders: 7, given: 7000, brought: 3 * 7 * 4000 });
    expect(effect?.uplift).toBeCloseTo(1.5);
  });

  it('turns into a decision when it cost more than it brought', () => {
    const { decisions } = run(makeDataset(campaign(2, 4000)));
    expect(decisions).toContainEqual({ kind: 'dropDiscount', code: 'SALE', stake: 28_000, given: 28_000, brought: 0 });
  });

  it('is not judged without four weeks of history', () => {
    const [effect] = run(makeDataset(campaign(5, 1000, 20))).discounts;
    expect(effect?.brought).toBeNull();
    expect(effect?.given).toBe(7000);
  });

  it('is not judged for a standing offer', () => {
    const orders = Array.from({ length: 200 }, (_, i) => ({ day: 20_500 + i, ...(i > 40 && { code: 'HELLO', discount: 100 }), lines: [{ product: 'A', value: 10_000 }] }));
    expect(run(makeDataset(orders)).discounts[0]?.brought).toBeNull();
  });
});

describe('decisions', () => {
  const steady = (product: string, quantity: number, value: number, unitCost: number, extra: Partial<TestOrder> = {}): TestOrder[] =>
    Array.from({ length: 60 }, (_, i) => ({ day: 20_500 + i, lines: [{ product, quantity, value, unitCost }], ...extra }));

  it('rank by money at stake and name the cost that stands out', () => {
    const dataset = makeDataset(
      [...steady('Lamp', 2, 200_000, 50_000, { shippingCost: 120_000 }), ...steady('Mug', 4, 40_000, 3000, { shippingCost: 2000 }), ...steady('Spoon', 1, 20_000, 2000, { shippingCost: 500 })],
      { Mug: 20 },
    );
    const { decisions } = run(dataset);
    const stakes = decisions.map(({ stake }) => stake);
    expect(decisions.map(({ kind }) => kind)).toEqual(['fixLoss', 'pushProduct', 'reorder']);
    expect(stakes).toEqual([...stakes].sort((a, b) => b - a));
    expect(decisions[0]).toMatchObject({ product: 'Lamp', driver: 'shipping', bestSeller: true, currentPrice: 100_000, breakEvenPrice: 110_000 });
  });

  it('count only the days the shelf would be empty', () => {
    // Four a day and 20 in stock: five days left, nine empty days before the order arrives.
    const { decisions } = run(makeDataset(steady('Mug', 4, 40_000, 3000), { Mug: 20 }));
    expect(decisions[0]).toMatchObject({ kind: 'reorder', coverDays: 5, emptyDays: 9, stake: 9 * 4 * 7000 });
  });

  it('do not suggest a price increase nobody would accept', () => {
    const { decisions } = run(makeDataset(steady('Lamp', 1, 100_000, 180_000)));
    expect(decisions[0]).toMatchObject({ kind: 'fixLoss', breakEvenPrice: null });
  });

  it('ignore a loss on a handful of sales', () => {
    expect(run(makeDataset(steady('Lamp', 1, 1000, 9000).slice(0, 4))).decisions).toEqual([]);
  });

  it('standoutCost compares shares of sales, not amounts', () => {
    const pnl = (parts: Partial<Pnl['parts']>): Pnl => ({ ...emptyPnl(), goods: 1000, parts: { ...emptyPnl().parts, ...parts } });
    expect(standoutCost(pnl({ productCost: 500, returns: 300 }), pnl({ productCost: 480, returns: 50 })).part).toBe('returns');
  });
});

describe('what-if', () => {
  const dataset = makeDataset(randomOrders(21, 300));
  const products = run(dataset, 'all', sampleAssumptions('EGP')).products;
  const base = products[0]?.pnl ?? emptyPnl();

  it('changes nothing when nothing changes', () => {
    for (const { pnl } of products) expect(simulate(pnl, NO_CHANGE)).toEqual(pnl);
  });

  it('always reconciles', () => {
    for (const { pnl } of products) {
      expect(reconciles(simulate(pnl, { price: 0.13, shipping: -0.4, units: -0.21, discountRate: 0.07 }))).toBe(true);
    }
  });

  it('keeps product cost and ads when only the price moves', () => {
    const result = simulate(base, { ...NO_CHANGE, price: 0.1 });
    expect(result.parts.productCost).toBe(base.parts.productCost);
    expect(result.parts.ads).toBe(base.parts.ads);
    expect(result.kept).toBeGreaterThan(base.kept);
  });

  it('finds the price at which the product breaks even', () => {
    for (const { pnl } of products) {
      const change = breakEvenPriceChange(pnl);
      if (change === null) continue;
      expect(Math.abs(simulate(pnl, { ...NO_CHANGE, price: change }).kept)).toBeLessThanOrEqual(3);
    }
  });

  it('finds how many sales may be lost before the change stops paying', () => {
    const steady = { ...emptyPnl(), goods: 100_000, kept: 40_000, parts: { ...emptyPnl().parts, productCost: 60_000 } };
    const change = { ...NO_CHANGE, price: 0.2 };
    const units = unitsToMatchToday(steady, change);
    expect(units).toBeCloseTo(-1 / 3);
    expect(simulate(steady, { ...change, units: units ?? 0 }).kept).toBeCloseTo(40_000, -1);
  });

  it('survives a product with no sales', () => {
    expect(simulate(emptyPnl(), { price: 1, shipping: 1, units: 1, discountRate: 0.5 }).kept).toBe(0);
    expect(breakEvenPriceChange(emptyPnl())).toBeNull();
  });
});

describe('sanitizeAssumptions', () => {
  it('clamps what inputs and storage may contain', () => {
    const clean = sanitizeAssumptions({ ...noCosts, productCostPercent: 400, shippingPerOrder: -5, feePercent: NaN, restockDays: 0 });
    expect(clean).toMatchObject({ productCostPercent: 100, shippingPerOrder: 0, feePercent: 0, restockDays: 1 });
  });
});
