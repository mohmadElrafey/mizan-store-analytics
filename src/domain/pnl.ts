import { scaleToTotal } from './allocate';

/** In the order the money leaves: first what is never received, then what is paid out. */
export const COST_PARTS = ['discounts', 'returns', 'productCost', 'shipping', 'fees', 'ads'] as const;
export type CostPart = (typeof COST_PARTS)[number];
export type PartAmounts = Record<CostPart, number>;

/**
 * Profit and loss for any group of order lines, in minor units.
 * Always true: goods + delivery = sales = sum(parts) + kept.
 */
export interface Pnl {
  /** Goods at list price, before discounts. */
  goods: number;
  /** Delivery paid by customers. */
  delivery: number;
  parts: PartAmounts;
  /** How much of each part rests on an assumption and not on the file. */
  assumed: PartAmounts;
  /** The share of `parts.returns` that went back to customers; the rest is handling and write-offs. */
  refunds: number;
  kept: number;
}

export const zeroParts = (): PartAmounts => ({
  discounts: 0,
  returns: 0,
  productCost: 0,
  shipping: 0,
  fees: 0,
  ads: 0,
});

export const emptyPnl = (): Pnl => ({
  goods: 0,
  delivery: 0,
  parts: zeroParts(),
  assumed: zeroParts(),
  refunds: 0,
  kept: 0,
});

export const salesOf = (pnl: Pnl): number => pnl.goods + pnl.delivery;

export const keptRate = (pnl: Pnl): number => {
  const sales = salesOf(pnl);
  return sales > 0 ? pnl.kept / sales : 0;
};

export interface Split {
  parts: PartAmounts;
  kept: number;
}

/** The same breakdown scaled to a round total (100.00, or the price of one unit), still adding up exactly. */
export function splitTotal(pnl: Pnl, target: number): Split {
  const scaled = scaleToTotal([...COST_PARTS.map((part) => pnl.parts[part]), pnl.kept], target);
  const parts = zeroParts();
  COST_PARTS.forEach((part, index) => {
    parts[part] = scaled[index] ?? 0;
  });
  return { parts, kept: scaled[COST_PARTS.length] ?? 0 };
}

/** Where 100.00 of sales goes, in hundredths: the parts and what is kept sum to exactly 10,000. */
export const perHundred = (pnl: Pnl): Split => splitTotal(pnl, 10_000);

export const scaleAmount = (amount: number, factor: number): number => Math.round(amount * factor);
