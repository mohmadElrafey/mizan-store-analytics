import type { Assumptions, NumericAssumption } from './assumptions';
import type { DayRange } from './calendar';
import { at, type Dataset } from './dataset';

interface Known {
  known: number;
  total: number;
}

/** What the file itself says, so the page can separate facts from assumptions. */
export interface DatasetInfo {
  orders: number;
  products: number;
  range: DayRange;
  /** Products with a cost, orders with a shipping cost, orders with a payment fee. */
  cost: Known;
  shipping: Known;
  fee: Known;
}

/** The assumptions a file can replace, the coverage that tells how far it does, and the owner's veto. */
const REPLACEABLE = {
  productCostPercent: { known: 'cost', override: 'overrideCost' },
  shippingPerOrder: { known: 'shipping', override: 'overrideShipping' },
  feePercent: { known: 'fee', override: 'overrideFee' },
} as const;

export type Origin =
  | { from: 'assumption' }
  | { from: 'overridden' | 'file' | 'both'; coverage: Known; override: (typeof REPLACEABLE)[keyof typeof REPLACEABLE]['override'] };

/** Whether a figure is read from the file, assumed, or assumed only where the file is silent. */
export function originOf(key: NumericAssumption, info: DatasetInfo, assumptions: Assumptions): Origin {
  if (!(key in REPLACEABLE)) return { from: 'assumption' };
  const { known, override } = REPLACEABLE[key as keyof typeof REPLACEABLE];
  const coverage = info[known];
  if (coverage.known === 0) return { from: 'assumption' };
  return { from: assumptions[override] ? 'overridden' : coverage.known === coverage.total ? 'file' : 'both', coverage, override };
}

export function describeDataset({ products, orders, lines, range }: Dataset): DatasetInfo {
  const withCost = new Set<number>();
  for (let i = 0; i < lines.product.length; i++) {
    if (!Number.isNaN(at(lines.unitCost, i))) withCost.add(at(lines.product, i));
  }
  const count = orders.day.length;
  const known = (column: Float64Array): Known => ({
    known: column.reduce((sum, value) => sum + (Number.isNaN(value) ? 0 : 1), 0),
    total: count,
  });
  return {
    orders: count,
    products: products.length,
    range,
    cost: { known: withCost.size, total: products.length },
    shipping: known(orders.shippingCost),
    fee: known(orders.fee),
  };
}
