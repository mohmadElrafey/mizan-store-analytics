import type { Assumptions } from './assumptions';
import { type DayRange, inRange, rangeLength } from './calendar';
import { at, type Dataset } from './dataset';
import { type Decision, decide } from './decisions';
import { type DiscountEffect, discountEffects } from './discounts';
import { addLine, type Ledger } from './ledger';
import { type Bucket, type BucketUnit, bucketsFor, bucketUnit, type PeriodId, resolvePeriod } from './period';
import { emptyPnl, type Pnl, salesOf } from './pnl';
import { type StockLevel, stockLevel, velocityRange } from './stock';

export interface ProductResult {
  key: string;
  name: string;
  sku: string | null;
  units: number;
  returnedUnits: number;
  orders: number;
  pnl: Pnl;
  stock: StockLevel | null;
}

export interface TrendPoint extends Bucket {
  sales: number;
  kept: number;
  orders: number;
}

export interface Trend {
  unit: BucketUnit;
  points: TrendPoint[];
  /** The bucket-by-bucket equivalent of the previous period, when there is one. */
  previous: TrendPoint[] | null;
}

export interface GroupTotal {
  range: DayRange;
  orders: number;
  pnl: Pnl;
}

export interface Analysis {
  period: PeriodId;
  current: GroupTotal;
  previous: GroupTotal | null;
  products: ProductResult[];
  trend: Trend;
  discounts: DiscountEffect[];
  decisions: Decision[];
  hasStock: boolean;
}

export function analyse(
  dataset: Dataset,
  ledger: Ledger,
  requested: PeriodId,
  assumptions: Assumptions,
): Analysis {
  const period = resolvePeriod(requested, dataset.range);
  const current = totalFor(dataset, ledger, period.range);
  const products = productResults(dataset, ledger, period.range);
  const discounts = discountEffects(dataset, ledger).filter(
    ({ run }) => run.from <= period.range.to && run.to >= period.range.from,
  );
  return {
    period: period.id,
    current,
    previous: period.previous && totalFor(dataset, ledger, period.previous),
    products,
    trend: trendFor(dataset, ledger, period.range, period.previous),
    discounts,
    decisions: decide({
      products,
      total: current.pnl,
      discounts,
      periodDays: rangeLength(period.range),
      restockDays: assumptions.restockDays,
    }),
    hasStock: dataset.products.some((product) => product.stock !== null),
  };
}

function totalFor({ orders, lines }: Dataset, ledger: Ledger, range: DayRange): GroupTotal {
  const pnl = emptyPnl();
  let count = 0;
  let lastOrder = -1;
  for (let i = 0; i < lines.order.length; i++) {
    const order = at(lines.order, i);
    if (!inRange(at(orders.day, order), range)) continue;
    addLine(pnl, ledger, i);
    if (order !== lastOrder) count++;
    lastOrder = order;
  }
  return { range, orders: count, pnl };
}

function productResults({ products, orders, lines, range: file }: Dataset, ledger: Ledger, range: DayRange): ProductResult[] {
  const window = velocityRange(file);
  const recentUnits = new Float64Array(products.length);
  const lastOrder = new Int32Array(products.length).fill(-1);
  const results = products.map((product) => ({
    key: product.key,
    name: product.name,
    sku: product.sku,
    units: 0,
    returnedUnits: 0,
    orders: 0,
    pnl: emptyPnl(),
  }));

  for (let i = 0; i < lines.order.length; i++) {
    const order = at(lines.order, i);
    const day = at(orders.day, order);
    const product = at(lines.product, i);
    if (inRange(day, window)) {
      recentUnits[product] = at(recentUnits, product) + at(lines.quantity, i) - at(lines.returned, i);
    }
    const result = results[product];
    if (!result || !inRange(day, range)) continue;
    addLine(result.pnl, ledger, i);
    result.units += at(lines.quantity, i);
    result.returnedUnits += at(lines.returned, i);
    if (lastOrder[product] !== order) result.orders++;
    lastOrder[product] = order;
  }

  return results
    .map((result, index) => {
      const stock = products[index]?.stock ?? null;
      return { ...result, stock: stock === null ? null : stockLevel(stock, at(recentUnits, index), window) };
    })
    .filter((result) => result.units > 0);
}

/** Sales and profit over time, for the whole store or for a single product. */
export function trendFor(
  dataset: Dataset,
  ledger: Ledger,
  range: DayRange,
  previous: DayRange | null,
  productKey?: string,
): Trend {
  const unit = bucketUnit(range);
  const product = productKey === undefined ? -1 : dataset.products.findIndex(({ key }) => key === productKey);
  const pointsFor = (span: DayRange): TrendPoint[] => {
    const points = bucketsFor(span, unit).map((bucket) => ({ ...bucket, sales: 0, kept: 0, orders: 0 }));
    const bucketOfDay = new Int32Array(rangeLength(span));
    points.forEach((point, index) => bucketOfDay.fill(index, point.from - span.from, point.to - span.from + 1));

    let lastOrder = -1;
    for (let i = 0; i < dataset.lines.order.length; i++) {
      if (product >= 0 && at(dataset.lines.product, i) !== product) continue;
      const order = at(dataset.lines.order, i);
      const day = at(dataset.orders.day, order);
      if (!inRange(day, span)) continue;
      const point = points[at(bucketOfDay, day - span.from)];
      if (!point) continue;
      point.sales += at(ledger.goods, i) + at(ledger.delivery, i);
      point.kept += at(ledger.kept, i);
      if (order !== lastOrder) point.orders++;
      lastOrder = order;
    }
    return points;
  };
  return { unit, points: pointsFor(range), previous: previous && pointsFor(previous) };
}

export const returnRate = ({ units, returnedUnits }: Pick<ProductResult, 'units' | 'returnedUnits'>): number =>
  units > 0 ? returnedUnits / units : 0;

export const changeOf = (now: number, before: number): number | null =>
  before > 0 ? now / before - 1 : null;

export const salesChange = ({ current, previous }: Analysis): number | null =>
  previous && changeOf(salesOf(current.pnl), salesOf(previous.pnl));

export const keptChange = ({ current, previous }: Analysis): number | null =>
  previous && changeOf(current.pnl.kept, previous.pnl.kept);
