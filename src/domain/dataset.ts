import type { DayRange } from './calendar';

export interface Product {
  /** Stable identity: the SKU when the file has one, otherwise the name. */
  key: string;
  name: string;
  sku: string | null;
  stock: number | null;
}

/**
 * Orders are stored column by column in typed arrays: 100,000 rows stay small, cheap to loop over and
 * cheap to keep in IndexedDB. Money is in integer minor units. NaN means "the file did not say".
 */
export interface OrderColumns {
  day: Int32Array;
  discount: Float64Array;
  shippingCharged: Float64Array;
  shippingCost: Float64Array;
  fee: Float64Array;
  /** Money given back without the goods coming back. Full returns are recorded on the lines. */
  partialRefund: Float64Array;
  /** Index into `codes`, or -1. */
  code: Int32Array;
}

export interface LineColumns {
  /** Lines are sorted by order, so the lines of one order are always next to each other. */
  order: Int32Array;
  product: Int32Array;
  quantity: Float64Array;
  returned: Float64Array;
  /** Quantity times list price, before any discount. */
  listValue: Float64Array;
  discount: Float64Array;
  unitCost: Float64Array;
}

export interface Dataset {
  products: Product[];
  codes: string[];
  orders: OrderColumns;
  lines: LineColumns;
  range: DayRange;
}

export const at = (column: ArrayLike<number>, index: number): number => column[index] ?? 0;
