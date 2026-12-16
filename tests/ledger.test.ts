import { describe, expect, it } from 'vitest';
import { sampleAssumptions } from '../src/domain/assumptions';
import { monthOf } from '../src/domain/calendar';
import type { Dataset } from '../src/domain/dataset';
import { addLine, adSpendInMonth, buildLedger } from '../src/domain/ledger';
import { COST_PARTS, emptyPnl, perHundred, type Pnl, salesOf } from '../src/domain/pnl';
import { day, makeDataset, noCosts, randomOrders, reconciles } from './helpers';

const D = day('2026-03-10');

function total(dataset: Dataset, assumptions = noCosts): Pnl {
  const ledger = buildLedger(dataset, assumptions);
  const pnl = emptyPnl();
  for (let i = 0; i < dataset.lines.order.length; i++) addLine(pnl, ledger, i);
  return pnl;
}
function perLine(dataset: Dataset, assumptions = noCosts): Pnl[] {
  const ledger = buildLedger(dataset, assumptions);
  return Array.from(dataset.lines.order, (_, i) => {
    const pnl = emptyPnl();
    addLine(pnl, ledger, i);
    return pnl;
  });
}

describe('discounts', () => {
  it('splits an order discount by what is left of each line after its own discount', () => {
    const [a, b] = perLine(
      makeDataset([{ day: D, discount: 3000, lines: [{ product: 'A', value: 20_000, discount: 10_000 }, { product: 'B', value: 20_000 }] }]),
    );
    expect(a?.parts.discounts).toBe(11_000);
    expect(b?.parts.discounts).toBe(2000);
  });

  it('never gives away more than the goods were worth', () => {
    const pnl = total(makeDataset([{ day: D, discount: 99_999, lines: [{ product: 'A', value: 5000, discount: 8000 }] }]));
    expect(pnl.parts.discounts).toBe(5000);
    expect(pnl.kept).toBe(0);
  });
});

describe('shipping', () => {
  it('uses the figure in the file, shared by number of pieces', () => {
    const dataset = makeDataset([{ day: D, shippingCost: 9000, lines: [{ product: 'A', value: 100, quantity: 2 }, { product: 'B', value: 90_000 }] }]);
    const [a, b] = perLine(dataset, { ...noCosts, shippingPerOrder: 5000 });
    expect([a?.parts.shipping, b?.parts.shipping]).toEqual([6000, 3000]);
    expect(a?.assumed.shipping).toBe(0);
  });

  it('falls back to the assumption and marks it as assumed', () => {
    const pnl = total(makeDataset([{ day: D, lines: [{ product: 'A', value: 100 }] }]), { ...noCosts, shippingPerOrder: 5000 });
    expect(pnl.parts.shipping).toBe(5000);
    expect(pnl.assumed.shipping).toBe(5000);
  });

  it('treats a shipping cost of zero in the file as a fact, not as missing', () => {
    const pnl = total(makeDataset([{ day: D, shippingCost: 0, lines: [{ product: 'A', value: 100 }] }]), { ...noCosts, shippingPerOrder: 5000 });
    expect(pnl.parts.shipping).toBe(0);
  });

  it('lets the owner override the file', () => {
    const dataset = makeDataset([{ day: D, shippingCost: 9000, lines: [{ product: 'A', value: 100 }] }]);
    const pnl = total(dataset, { ...noCosts, shippingPerOrder: 5000, overrideShipping: true });
    expect(pnl.parts.shipping).toBe(5000);
    expect(pnl.assumed.shipping).toBe(5000);
  });

  it('counts delivery paid by the customer as money in', () => {
    const pnl = total(makeDataset([{ day: D, shippingCharged: 4500, lines: [{ product: 'A', value: 10_000 }] }]));
    expect(salesOf(pnl)).toBe(14_500);
    expect(pnl.kept).toBe(14_500);
  });
});

describe('payment fees', () => {
  it('are charged on what was collected, after discount and with delivery', () => {
    const dataset = makeDataset([{ day: D, discount: 1000, shippingCharged: 500, lines: [{ product: 'A', value: 10_500 }] }]);
    expect(total(dataset, { ...noCosts, feePercent: 3 }).parts.fees).toBe(300);
  });

  it('are not refunded when the goods come back', () => {
    const dataset = makeDataset([{ day: D, lines: [{ product: 'A', value: 10_000, returned: 1 }] }]);
    const pnl = total(dataset, { ...noCosts, feePercent: 3 });
    expect(pnl.parts.fees).toBe(300);
    expect(pnl.kept).toBe(-300);
  });
});

describe('returns', () => {
  const returned = makeDataset([
    { day: D, discount: 2000, shippingCost: 6000, lines: [{ product: 'A', value: 20_000, quantity: 2, returned: 1, unitCost: 5000 }] },
  ]);

  it('refund what was paid for the returned pieces, not the list price', () => {
    expect(total(returned).refunds).toBe(9000);
  });

  it('charge product cost only for pieces that stayed sold', () => {
    expect(total(returned).parts.productCost).toBe(5000);
  });

  it('write off the share of goods that cannot be sold again', () => {
    expect(total(returned, { ...noCosts, resellablePercent: 80 }).parts.returns).toBe(9000 + 1000);
  });

  it('cost one handling fee per order, however many lines came back', () => {
    const dataset = makeDataset([{ day: D, lines: [{ product: 'A', value: 100, returned: 1 }, { product: 'B', value: 100, returned: 1 }, { product: 'C', value: 100 }] }]);
    const [a, b, c] = perLine(dataset, { ...noCosts, returnHandling: 5001 });
    expect([a, b, c].map((line) => line?.assumed.returns)).toEqual([2501, 2500, 0]);
  });

  it('a partial refund lowers income but the goods stay sold', () => {
    const pnl = total(makeDataset([{ day: D, partialRefund: 3000, lines: [{ product: 'A', value: 10_000, unitCost: 4000 }] }]));
    expect(pnl.parts).toMatchObject({ returns: 3000, productCost: 4000 });
    expect(pnl.kept).toBe(3000);
  });
});

describe('product cost', () => {
  const dataset = makeDataset([{ day: D, lines: [{ product: 'A', value: 10_000, unitCost: 3000 }, { product: 'B', value: 10_000 }] }]);

  it('is assumed only where the file is silent', () => {
    const pnl = total(dataset, { ...noCosts, productCostPercent: 50 });
    expect(pnl.parts.productCost).toBe(8000);
    expect(pnl.assumed.productCost).toBe(5000);
  });

  it('is assumed everywhere when the owner overrides the file', () => {
    expect(total(dataset, { ...noCosts, productCostPercent: 50, overrideCost: true }).assumed.productCost).toBe(10_000);
  });
});

describe('ads', () => {
  it('charge a partly covered month pro rata', () => {
    const march = monthOf(day('2026-03-01'));
    expect(adSpendInMonth(march, { from: day('2026-03-17'), to: day('2026-05-01') }, 31_000)).toBe(15_000);
  });

  it('stay within their month and pass over a month without orders', () => {
    const dataset = makeDataset([
      { day: day('2026-01-01'), lines: [{ product: 'A', value: 100 }] },
      { day: day('2026-03-31'), lines: [{ product: 'A', value: 100 }] },
    ]);
    const [january, march] = perLine(dataset, { ...noCosts, adsPerMonth: 10_000 });
    expect(january?.parts.ads).toBe(10_000);
    expect(march?.parts.ads).toBe(20_000);
  });
});

describe('reconciliation', () => {
  it.each([1, 2, 3, 4, 5])('sales = parts + kept on every line and in total (seed %i)', (seed) => {
    const orders = randomOrders(seed, 400);
    const dataset = makeDataset(orders);
    const assumptions = { ...sampleAssumptions('EGP'), feePercent: 2.35, resellablePercent: 71 };
    const lines = perLine(dataset, assumptions);
    expect(lines.every(reconciles)).toBe(true);

    const pnl = total(dataset, assumptions);
    expect(reconciles(pnl)).toBe(true);
    for (const part of COST_PARTS) expect(Number.isInteger(pnl.parts[part])).toBe(true);

    // Checked against the orders themselves, not against the ledger.
    const add = (read: (order: (typeof orders)[number]) => number): number => orders.reduce((sum, order) => sum + read(order), 0);
    expect(salesOf(pnl)).toBe(add((order) => (order.shippingCharged ?? 0) + order.lines.reduce((sum, line) => sum + line.value, 0)));
    expect(pnl.parts.shipping).toBe(add((order) => order.shippingCost ?? assumptions.shippingPerOrder));
    let ads = 0;
    for (let month = monthOf(dataset.range.from); month <= monthOf(dataset.range.to); month++) {
      ads += adSpendInMonth(month, dataset.range, assumptions.adsPerMonth);
    }
    expect(pnl.parts.ads).toBe(ads);
  });

  it('the parts of the 100 add up to exactly 100.00, in profit and in loss', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const dataset = makeDataset(randomOrders(seed, 3 + seed));
      const pnl = total(dataset, { ...sampleAssumptions('EGP'), adsPerMonth: seed * 20_000 });
      const { parts, kept } = perHundred(pnl);
      expect(COST_PARTS.reduce((sum, part) => sum + parts[part], 0) + kept).toBe(10_000);
      if (Math.abs(pnl.kept) > salesOf(pnl) / 1000) expect(Math.sign(kept)).toBe(Math.sign(pnl.kept));
    }
  });
});
