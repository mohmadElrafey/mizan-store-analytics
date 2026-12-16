import { type DayRange, rangeLength } from './calendar';
import { at, type Dataset } from './dataset';
import type { Ledger } from './ledger';

const BASELINE_DAYS = 28;
/** A code in use for longer than this is a standing offer: there is no "before" to compare it with. */
const LONGEST_CAMPAIGN = 62;

export interface DiscountEffect {
  code: string;
  run: DayRange;
  orders: number;
  /** Discount given away, in minor units. */
  given: number;
  /** Profit from the sales above the usual pace; null when the file offers no fair comparison. */
  brought: number | null;
  /** Change in pieces sold per day against the four weeks before. */
  uplift: number | null;
}

/**
 * Did a discount pay for itself? For the products bought with the code, compare pieces sold per day
 * during the campaign with the four weeks before it. The extra pieces, valued at what one piece earned
 * before the campaign, are what the code brought.
 */
export function discountEffects(dataset: Dataset, ledger: Ledger): DiscountEffect[] {
  return dataset.codes
    .map((code, index) => effectOf(dataset, ledger, code, index))
    .filter((effect): effect is DiscountEffect => effect !== null)
    .sort((a, b) => b.given - a.given);
}

function effectOf(dataset: Dataset, ledger: Ledger, code: string, codeIndex: number): DiscountEffect | null {
  const { orders, lines, range } = dataset;
  const run: DayRange = { from: Infinity, to: -Infinity };
  const products = new Set<number>();
  let given = 0;
  let orderCount = 0;
  let lastOrder = -1;

  for (let i = 0; i < lines.order.length; i++) {
    const order = at(lines.order, i);
    if (at(orders.code, order) !== codeIndex) continue;
    const day = at(orders.day, order);
    run.from = Math.min(run.from, day);
    run.to = Math.max(run.to, day);
    products.add(at(lines.product, i));
    given += at(ledger.parts.discounts, i);
    if (order !== lastOrder) orderCount++;
    lastOrder = order;
  }
  if (orderCount === 0 || given === 0) return null;

  const before: DayRange = { from: run.from - BASELINE_DAYS, to: run.from - 1 };
  const comparable = before.from >= range.from && rangeLength(run) <= LONGEST_CAMPAIGN;
  if (!comparable) return { code, run, orders: orderCount, given, brought: null, uplift: null };

  const usual = tally(dataset, ledger, before, products);
  const during = tally(dataset, ledger, run, products);
  let brought = 0;
  for (const product of products) {
    const past = usual.get(product);
    if (!past || past.netUnits <= 0) continue;
    const expected = (past.units / BASELINE_DAYS) * rangeLength(run);
    const extra = (during.get(product)?.units ?? 0) - expected;
    brought += extra * (past.contribution / past.units);
  }
  const unitsPerDay = (totals: Map<number, Tally>, days: number): number =>
    [...totals.values()].reduce((sum, t) => sum + t.units, 0) / days;
  const pace = unitsPerDay(usual, BASELINE_DAYS);
  return {
    code,
    run,
    orders: orderCount,
    given,
    brought: Math.round(brought),
    uplift: pace > 0 ? unitsPerDay(during, rangeLength(run)) / pace - 1 : null,
  };
}

interface Tally {
  units: number;
  netUnits: number;
  /** Kept plus ads: ad spend is the same whether or not the extra pieces sell. */
  contribution: number;
}

function tally(dataset: Dataset, ledger: Ledger, range: DayRange, products: Set<number>): Map<number, Tally> {
  const { orders, lines } = dataset;
  const totals = new Map<number, Tally>();
  for (let i = 0; i < lines.order.length; i++) {
    const product = at(lines.product, i);
    const day = at(orders.day, at(lines.order, i));
    if (day < range.from || day > range.to || !products.has(product)) continue;
    const entry = totals.get(product) ?? { units: 0, netUnits: 0, contribution: 0 };
    entry.units += at(lines.quantity, i);
    entry.netUnits += at(lines.quantity, i) - at(lines.returned, i);
    entry.contribution += at(ledger.kept, i) + at(ledger.parts.ads, i);
    totals.set(product, entry);
  }
  return totals;
}
