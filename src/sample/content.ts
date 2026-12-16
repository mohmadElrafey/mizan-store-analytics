// The server reads this file too, and Node resolves imports as written: see "The server" in the README.
import type { StartingFigures } from '../domain/assumptions.js';

/** What the owner of the demo controls. The orders of the year are generated from it, never stored. */
export interface SampleContent {
  products: SampleProduct[];
  campaigns: Campaign[];
  store: StoreSettings;
  orders: TypedOrder[];
}

export interface SampleProduct {
  /** Never shown and never reused. The random choices hang on it, so names, codes and places in the list are free to change. */
  id: number;
  sku: string;
  en: string;
  ar: string;
  /** Egyptian pounds, like every amount here. */
  price: number;
  /** Null when the orders file has no cost for it, as happens with a product added in a hurry. */
  cost: number | null;
  /** Relative chance of being the piece that starts an order. */
  demand: number;
  /** What the courier adds for a piece this size, on top of the normal delivery. */
  bulk: number;
  returnPercent: number;
  /** How many times the usual demand in the weeks around Ramadan. */
  seasonBoost: number;
  /** Days the stock on the shelf should last at the current speed. */
  coverDays: number;
  hidden: boolean;
}

export interface Campaign {
  id: number;
  code: string;
  /** First and last day, as "2026-11-23". */
  from: string;
  to: string;
  /** Discount as a share of the basket. */
  offPercent: number;
  /** Share of orders that use the code. */
  usePercent: number;
  /** How much busier the store gets. */
  busierPercent: number;
  hidden: boolean;
}

export interface StoreSettings {
  ordersPerDay: number;
  shippingCharged: number;
  /** Baskets from this value on are delivered free. */
  freeShippingFrom: number;
  /** A code that works all year, outside the campaigns. */
  welcomeCode: string;
  welcomeOffPercent: number;
  welcomeUsePercent: number;
  /** What the visitor's panel starts from. */
  assumptions: StartingFigures;
}

export const ORDER_STATUSES = ['sold', 'returned', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** An order typed by the owner, on top of the generated ones. */
export interface TypedOrder {
  id: number;
  day: string;
  status: OrderStatus;
  lines: { product: number; quantity: number }[];
  code: string;
  discount: number;
  shippingCharged: number;
  /** What the courier took. */
  shippingCost: number;
}

/** The generated year. Typed orders after it stretch it: the store goes on trading until the last of them. */
export const SAMPLE_YEAR = { from: '2025-12-01', to: '2026-11-30' } as const;
/** Two more years are plenty for a demo, and they cap the work in the visitor's browser. */
export const LAST_DATE = '2028-12-31';

/** The same content with one version number, which changes on every save. Null content means the original. */
export interface SampleVersion {
  version: number;
  content: SampleContent | null;
}
