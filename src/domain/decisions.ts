import { DAYS_PER_MONTH } from './calendar';
import type { DiscountEffect } from './discounts';
import { COST_PARTS, type CostPart, keptRate, type Pnl, salesOf } from './pnl';
import { daysWithoutStock, type StockLevel } from './stock';
import { breakEvenPriceChange } from './whatif';

/** What a decision is worth, and over what horizon the money is counted. */
interface Stake {
  stake: number;
}
export interface FixLoss extends Stake {
  kind: 'fixLoss';
  product: string;
  bestSeller: boolean;
  /** The cost that stands out most against the rest of the store. */
  driver: CostPart;
  driverShare: number;
  storeShare: number;
  currentPrice: number;
  /** Null when no reasonable price increase would save the product. */
  breakEvenPrice: number | null;
}
export interface Reorder extends Stake {
  kind: 'reorder';
  product: string;
  coverDays: number;
  emptyDays: number;
  perDay: number;
}
export interface DropDiscount extends Stake {
  kind: 'dropDiscount';
  code: string;
  given: number;
  brought: number;
}
export interface PushProduct extends Stake {
  kind: 'pushProduct';
  product: string;
  keptPerHundred: number;
  unitsPerMonth: number;
  contributionPerUnit: number;
}
export type Decision = FixLoss | Reorder | DropDiscount | PushProduct;

export interface DecisionProduct {
  key: string;
  units: number;
  returnedUnits: number;
  pnl: Pnl;
  stock: StockLevel | null;
}

export interface DecisionInput {
  products: readonly DecisionProduct[];
  total: Pnl;
  discounts: readonly DiscountEffect[];
  periodDays: number;
  restockDays: number;
}

const MIN_UNITS = 5;
const HIGHEST_SENSIBLE_INCREASE = 0.4;
const STRONG_KEPT_RATE = 0.25;
const PER_KIND = 2;
const MAX_DECISIONS = 5;

/** Every rule puts a price on itself; the list is simply ordered by that price. */
export function decide(input: DecisionInput): Decision[] {
  const strongest = [
    input.products.map((product) => fixLoss(product, input)),
    input.products.map((product) => reorder(product, input.restockDays)),
    input.discounts.map(dropDiscount),
    // Only one product is worth pushing at a time.
    byStake(input.products.map((product) => pushProduct(product, input))).slice(0, 1),
  ].flatMap((candidates) => byStake(candidates).slice(0, PER_KIND));
  return byStake(strongest).slice(0, MAX_DECISIONS);
}

function byStake(candidates: readonly (Decision | null)[]): Decision[] {
  return candidates
    .filter((decision): decision is Decision => decision !== null && decision.stake > 0)
    .sort((a, b) => b.stake - a.stake);
}

const perMonth = (amount: number, days: number): number => Math.round((amount * DAYS_PER_MONTH) / days);

function fixLoss(product: DecisionProduct, { products, total, periodDays }: DecisionInput): FixLoss | null {
  const { pnl, units } = product;
  if (pnl.kept >= 0 || units < MIN_UNITS) return null;
  const { part, own, store } = standoutCost(pnl, total);
  const currentPrice = Math.round(pnl.goods / units);
  const increase = breakEvenPriceChange(pnl);
  return {
    kind: 'fixLoss',
    product: product.key,
    bestSeller: products.every((other) => salesOf(other.pnl) <= salesOf(pnl)),
    stake: perMonth(-pnl.kept, periodDays),
    driver: part,
    driverShare: own,
    storeShare: store,
    currentPrice,
    breakEvenPrice:
      increase !== null && increase <= HIGHEST_SENSIBLE_INCREASE
        ? Math.ceil(Math.round(currentPrice * (1 + increase)) / 100) * 100
        : null,
  };
}

/** The cost whose share of sales exceeds the store's average by the widest margin. */
export function standoutCost(pnl: Pnl, total: Pnl): { part: CostPart; own: number; store: number } {
  const share = (source: Pnl, part: CostPart): number =>
    salesOf(source) > 0 ? source.parts[part] / salesOf(source) : 0;
  const [first, ...rest] = COST_PARTS.map((part) => ({ part, own: share(pnl, part), store: share(total, part) }));
  if (!first) throw new Error('unreachable: COST_PARTS is never empty');
  return rest.reduce((worst, next) => (next.own - next.store > worst.own - worst.store ? next : worst), first);
}

/** What one more sale adds: profit before ads, since the ad budget does not move with a single sale. */
export function contributionPerUnit(product: Pick<DecisionProduct, 'pnl' | 'units'>): number {
  return product.units > 0 ? (product.pnl.kept + product.pnl.parts.ads) / product.units : 0;
}

function reorder(product: DecisionProduct, restockDays: number): Reorder | null {
  const { stock } = product;
  if (!stock || stock.coverDays === null) return null;
  const emptyDays = daysWithoutStock(stock, restockDays);
  return {
    kind: 'reorder',
    product: product.key,
    stake: Math.round(emptyDays * stock.perDay * contributionPerUnit(product)),
    coverDays: stock.coverDays,
    emptyDays,
    perDay: stock.perDay,
  };
}

function dropDiscount({ code, given, brought }: DiscountEffect): DropDiscount | null {
  if (brought === null || brought >= given) return null;
  return { kind: 'dropDiscount', code, stake: given - Math.max(0, brought), given, brought: Math.max(0, brought) };
}

/** A product that keeps far more than the store does but sells less than the typical product. */
function pushProduct(product: DecisionProduct, { products, total, periodDays }: DecisionInput): PushProduct | null {
  const rate = keptRate(product.pnl);
  const strong = rate >= STRONG_KEPT_RATE && rate >= keptRate(total) * 1.5;
  if (!strong || product.units < MIN_UNITS || product.units >= median(products.map((p) => p.units))) return null;
  const unitsPerMonth = (product.units * DAYS_PER_MONTH) / periodDays;
  const contribution = contributionPerUnit(product);
  return {
    kind: 'pushProduct',
    product: product.key,
    stake: Math.round(unitsPerMonth * contribution),
    keptPerHundred: rate * 100,
    unitsPerMonth,
    contributionPerUnit: Math.round(contribution),
  };
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}
