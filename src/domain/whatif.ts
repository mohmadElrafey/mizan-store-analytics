import { COST_PARTS, type Pnl, salesOf, zeroParts } from './pnl';

export interface Change {
  /** Fractions: 0.1 is ten percent more. */
  price: number;
  shipping: number;
  units: number;
  /** New average discount as a share of list price; null keeps the current one. */
  discountRate: number | null;
}

export const NO_CHANGE: Change = { price: 0, shipping: 0, units: 0, discountRate: null };

export const discountRateOf = (pnl: Pnl): number => (pnl.goods > 0 ? pnl.parts.discounts / pnl.goods : 0);

const ratio = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

/**
 * Replays a product's period with other terms. Return rate, cost per piece and total ad spend stay as
 * they were; refunds and fees follow the money collected.
 */
export function simulate(base: Pnl, change: Change): Pnl {
  const volume = 1 + change.units;
  const goods = Math.round(base.goods * (1 + change.price) * volume);
  const delivery = Math.round(base.delivery * volume);
  const discounts =
    change.discountRate === null
      ? Math.round(base.parts.discounts * (1 + change.price) * volume)
      : Math.round(goods * change.discountRate);

  const paidBefore = base.goods - base.parts.discounts;
  const paid = goods - discounts;
  const refunds = Math.round(paid * ratio(base.refunds, paidBefore));
  const returnCosts = Math.round((base.parts.returns - base.refunds) * volume);

  const parts = zeroParts();
  parts.discounts = discounts;
  parts.returns = refunds + returnCosts;
  parts.productCost = Math.round(base.parts.productCost * volume);
  parts.shipping = Math.round(base.parts.shipping * (1 + change.shipping) * volume);
  parts.fees = Math.round((paid + delivery) * ratio(base.parts.fees, paidBefore + base.delivery));
  parts.ads = base.parts.ads;

  const result: Pnl = { goods, delivery, parts, assumed: base.assumed, refunds, kept: 0 };
  result.kept = salesOf(result) - COST_PARTS.reduce((sum, part) => sum + parts[part], 0);
  return result;
}

/** Price change at which the product neither makes nor loses money, with the same number of sales. */
export function breakEvenPriceChange(base: Pnl): number | null {
  const step = 0.5;
  const gain = (simulate(base, { ...NO_CHANGE, price: step }).kept - base.kept) / step;
  return gain > 0 ? -base.kept / gain : null;
}

/**
 * How far sales may fall after the change before the owner is worse off than today.
 * Null when the changed product does not cover its own costs at any volume.
 */
export function unitsToMatchToday(base: Pnl, change: Change): number | null {
  const changed = simulate(base, { ...change, units: 0 });
  const perVolume = changed.kept + changed.parts.ads;
  return perVolume > 0 ? (base.kept + base.parts.ads) / perVolume - 1 : null;
}
