import { type Assumptions, sampleAssumptions } from '../src/domain/assumptions';
import { dayFromYmd } from '../src/domain/calendar';
import type { Dataset } from '../src/domain/dataset';
import { COST_PARTS, type Pnl, salesOf } from '../src/domain/pnl';
import { createRandom } from '../src/sample/random';

export const day = (iso: string): number => {
  const [year = 0, month = 0, date = 0] = iso.split('-').map(Number);
  const value = dayFromYmd(year, month, date);
  if (value === null) throw new Error(`Bad test date ${iso}`);
  return value;
};

export interface TestLine {
  product: string;
  quantity?: number;
  returned?: number;
  /** Total list value in minor units. */
  value: number;
  discount?: number;
  unitCost?: number;
}
export interface TestOrder {
  day: number;
  lines: TestLine[];
  discount?: number;
  shippingCharged?: number;
  shippingCost?: number;
  fee?: number;
  partialRefund?: number;
  code?: string;
}

export function makeDataset(orders: TestOrder[], stock: Record<string, number> = {}): Dataset {
  const sorted = [...orders].sort((a, b) => a.day - b.day);
  const lines = sorted.flatMap((order, index) => order.lines.map((line) => ({ ...line, index })));
  const names = [...new Set(lines.map((line) => line.product))];
  const codes = [...new Set(sorted.flatMap((order) => order.code ?? []))];
  const column = (read: (order: TestOrder) => number): Float64Array => Float64Array.from(sorted, read);
  return {
    products: names.map((name) => ({ key: name, name, sku: null, stock: stock[name] ?? null })),
    codes,
    range: { from: sorted[0]?.day ?? 0, to: sorted.at(-1)?.day ?? 0 },
    orders: {
      day: Int32Array.from(sorted, (order) => order.day),
      discount: column((order) => order.discount ?? 0),
      shippingCharged: column((order) => order.shippingCharged ?? 0),
      shippingCost: column((order) => order.shippingCost ?? NaN),
      fee: column((order) => order.fee ?? NaN),
      partialRefund: column((order) => order.partialRefund ?? 0),
      code: Int32Array.from(sorted, (order) => (order.code ? codes.indexOf(order.code) : -1)),
    },
    lines: {
      order: Int32Array.from(lines, (line) => line.index),
      product: Int32Array.from(lines, (line) => names.indexOf(line.product)),
      quantity: Float64Array.from(lines, (line) => line.quantity ?? 1),
      returned: Float64Array.from(lines, (line) => line.returned ?? 0),
      listValue: Float64Array.from(lines, (line) => line.value),
      discount: Float64Array.from(lines, (line) => line.discount ?? 0),
      unitCost: Float64Array.from(lines, (line) => line.unitCost ?? NaN),
    },
  };
}

/** No costs at all unless a test asks for one, so each rule can be looked at alone. */
export const noCosts: Assumptions = {
  ...sampleAssumptions('EGP'),
  productCostPercent: 0,
  shippingPerOrder: 0,
  feePercent: 0,
  returnHandling: 0,
  resellablePercent: 100,
  adsPerMonth: 0,
};

export const sumParts = (pnl: Pnl): number => COST_PARTS.reduce((sum, part) => sum + pnl.parts[part], 0);
export const reconciles = (pnl: Pnl): boolean => salesOf(pnl) === sumParts(pnl) + pnl.kept;

/** Messy but valid orders: odd piastres, free items, discounts larger than the basket. */
export function randomOrders(seed: number, count: number): TestOrder[] {
  const random = createRandom(seed);
  const amount = (max: number): number => Math.floor(random.next() * max);
  return Array.from({ length: count }, () => ({
    day: day('2026-01-10') + amount(140),
    lines: Array.from({ length: 1 + amount(4) }, () => {
      const quantity = 1 + amount(5);
      return {
        product: `P${amount(12)}`,
        quantity,
        returned: random.chance(0.15) ? 1 + amount(quantity) : 0,
        value: random.chance(0.05) ? 0 : amount(99_999),
        discount: random.chance(0.2) ? amount(30_000) : 0,
        ...(random.chance(0.7) && { unitCost: amount(20_000) }),
      };
    }),
    discount: random.chance(0.3) ? amount(60_000) : 0,
    shippingCharged: random.chance(0.6) ? amount(7_000) : 0,
    ...(random.chance(0.5) && { shippingCost: amount(15_000) }),
    ...(random.chance(0.3) && { fee: amount(3_000) }),
    partialRefund: random.chance(0.1) ? amount(50_000) : 0,
    ...(random.chance(0.3) && { code: random.chance(0.5) ? 'A' : 'B' }),
  }));
}
