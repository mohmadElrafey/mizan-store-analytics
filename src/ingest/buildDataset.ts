import type { Dataset, Product } from '../domain/dataset';
import type { Mapping } from './columns';
import { type DateOrder, parseDate } from './dates';
import { type DecimalMark, parseMoney, parseQuantity } from './numbers';
import { type LineStatus, readStatus } from './statuses';
import { cleanText } from './text';

export interface ReadOptions {
  mapping: Mapping;
  dateOrder: DateOrder;
  decimalMark: DecimalMark;
}

export const ROW_PROBLEMS = ['noDate', 'badDate', 'noProduct', 'noPrice', 'badPrice', 'badQuantity'] as const;
export type RowProblem = (typeof ROW_PROBLEMS)[number];

export interface SkippedRow {
  row: number;
  problem: RowProblem;
  fields: string[];
}

export interface ReadSummary {
  rows: number;
  used: number;
  skipped: Record<RowProblem, number>;
  /** Left out on purpose: a cancelled order is neither a sale nor a cost. */
  cancelled: number;
  /** Statuses we did not recognise and counted as sold. */
  unknownStatuses: { text: string; rows: number }[];
  /** Amounts that could not be read in an optional column, treated as if the cell were empty. */
  unreadableCells: number;
  orders: number;
  products: number;
}

const KEPT_SKIPPED_ROWS = 20_000;
export const MAX_LINES = 1_000_000;

export class TooManyRowsError extends Error {}

interface OrderDraft {
  day: number | null;
  discount: number | null;
  shippingCharged: number | null;
  shippingCost: number | null;
  fee: number | null;
  refund: number | null;
  code: string;
  status: LineStatus | null;
  index: number;
}

interface LineDraft {
  order: OrderDraft;
  product: number;
  quantity: number;
  listValue: number;
  discount: number;
  unitCost: number;
  returned: boolean;
}

/**
 * Turns CSV rows into a dataset, one row at a time.
 *
 * Exports differ in how they repeat order-level values (shipping, discount, status) over the rows of one
 * order: some repeat them on every row, Shopify fills only the first. Taking the first value found per
 * order, and never adding them up, reads both correctly.
 */
export class DatasetBuilder {
  private readonly orders = new Map<string, OrderDraft>();
  private readonly lines: LineDraft[] = [];
  private readonly products: Product[] = [];
  private readonly productIndex = new Map<string, number>();
  private readonly lastCost: number[] = [];
  private readonly unknown = new Map<string, number>();
  readonly skippedRows: SkippedRow[] = [];
  readonly summary: ReadSummary = {
    rows: 0,
    used: 0,
    skipped: { noDate: 0, badDate: 0, noProduct: 0, noPrice: 0, badPrice: 0, badQuantity: 0 },
    cancelled: 0,
    unknownStatuses: [],
    unreadableCells: 0,
    orders: 0,
    products: 0,
  };

  constructor(private readonly options: ReadOptions) {}

  addRow(fields: string[], row: number): void {
    this.summary.rows++;
    const problem = this.readRow(fields, row);
    if (problem === null) return;
    this.summary.skipped[problem]++;
    if (this.skippedRows.length < KEPT_SKIPPED_ROWS) this.skippedRows.push({ row, problem, fields });
  }

  private readRow(fields: string[], row: number): RowProblem | null {
    const { mapping, dateOrder, decimalMark } = this.options;
    const cell = (column: number | undefined): string => (column === undefined ? '' : (fields[column] ?? '').trim());

    const orderKey = cleanText(cell(mapping.orderId));
    const known = orderKey === '' ? undefined : this.orders.get(orderKey);

    const dateText = cell(mapping.date);
    const day = dateText === '' ? (known?.day ?? null) : parseDate(dateText, dateOrder);
    if (day === null) return dateText === '' ? 'noDate' : 'badDate';

    const name = cleanText(cell(mapping.product));
    const sku = cleanText(cell(mapping.sku));
    if (name === '' && sku === '') return 'noProduct';

    const quantityText = cell(mapping.quantity);
    const quantity = quantityText === '' ? 1 : parseQuantity(quantityText, decimalMark);
    if (quantity === null || quantity <= 0 || quantity > 1e6) return 'badQuantity';

    const unitPriceText = cell(mapping.unitPrice);
    const priceText = unitPriceText || cell(mapping.lineTotal);
    if (priceText === '') return 'noPrice';
    const price = parseMoney(priceText, decimalMark);
    if (price === null || price < 0) return 'badPrice';
    const listValue = unitPriceText === '' ? price : Math.round(price * quantity);

    if (this.lines.length >= MAX_LINES) throw new TooManyRowsError();

    const order = known ?? this.openOrder(orderKey || `row ${row}`, day);
    order.discount ??= this.amount(cell(mapping.orderDiscount));
    order.shippingCharged ??= this.amount(cell(mapping.shippingCharged));
    order.shippingCost ??= this.amount(cell(mapping.shippingCost));
    order.fee ??= this.amount(cell(mapping.fee));
    order.refund ??= this.amount(cell(mapping.refund));
    order.code ||= cleanText(cell(mapping.discountCode)).toUpperCase();

    const status = this.status(cell(mapping.status), order);
    if (status === 'cancelled') {
      this.summary.cancelled++;
      return null;
    }
    const product = this.product(name, sku, cell(mapping.stock));
    const unitCost = this.amount(cell(mapping.unitCost));
    if (unitCost !== null) this.lastCost[product] = unitCost;

    this.lines.push({
      order,
      product,
      quantity,
      listValue,
      discount: this.amount(cell(mapping.lineDiscount)) ?? 0,
      unitCost: unitCost ?? NaN,
      returned: status === 'returned',
    });
    this.summary.used++;
    return null;
  }

  /** Optional amounts: some exports write discounts and costs as negative numbers, the size is what counts. */
  private amount(text: string): number | null {
    if (text === '') return null;
    const value = parseMoney(text, this.options.decimalMark);
    if (value === null) {
      if (!/^[-–—]+$/.test(text)) this.summary.unreadableCells++;
      return null;
    }
    return Math.abs(value);
  }

  private status(text: string, order: OrderDraft): LineStatus {
    if (text === '') return order.status ?? 'sold';
    const status = readStatus(text);
    if (status === 'unknown') {
      const label = cleanText(text).slice(0, 60);
      if (this.unknown.size < 1000 || this.unknown.has(label)) this.unknown.set(label, (this.unknown.get(label) ?? 0) + 1);
    }
    order.status ??= status;
    return status;
  }

  private openOrder(key: string, day: number): OrderDraft {
    const order: OrderDraft = {
      day,
      discount: null,
      shippingCharged: null,
      shippingCost: null,
      fee: null,
      refund: null,
      code: '',
      status: null,
      index: -1,
    };
    this.orders.set(key, order);
    return order;
  }

  private product(name: string, sku: string, stockText: string): number {
    const key = sku || name;
    let index = this.productIndex.get(key);
    if (index === undefined) {
      index = this.products.length;
      this.products.push({ key, name: name || sku, sku: sku || null, stock: null });
      this.productIndex.set(key, index);
    }
    const product = this.products[index];
    if (product && stockText !== '') {
      const stock = parseQuantity(stockText, this.options.decimalMark);
      if (stock === null) this.summary.unreadableCells++;
      else product.stock = Math.max(0, stock);
    }
    return index;
  }

  /** Null when not a single row could be used. */
  finish(): Dataset | null {
    const sortedOrders = this.numberOrders();
    const { summary, lines } = this;
    summary.orders = sortedOrders.length;
    summary.products = this.products.length;
    summary.unknownStatuses = [...this.unknown]
      .map(([text, rows]) => ({ text, rows }))
      .sort((a, b) => b.rows - a.rows)
      .slice(0, 5);
    if (lines.length === 0) return null;

    lines.sort((a, b) => a.order.index - b.order.index);
    this.markFullRefunds();

    const codes = [...new Set(sortedOrders.map((order) => order.code).filter(Boolean))];
    const codeIndex = new Map(codes.map((code, index) => [code, index]));
    const column = (read: (order: OrderDraft) => number): Float64Array => Float64Array.from(sortedOrders, read);
    const days = Int32Array.from(sortedOrders, (order) => order.day ?? 0);
    return {
      products: this.products,
      codes,
      range: {
        from: days.reduce((a, b) => Math.min(a, b), Infinity),
        to: days.reduce((a, b) => Math.max(a, b), -Infinity),
      },
      orders: {
        day: days,
        discount: column((order) => order.discount ?? 0),
        shippingCharged: column((order) => order.shippingCharged ?? 0),
        shippingCost: column((order) => order.shippingCost ?? NaN),
        fee: column((order) => order.fee ?? NaN),
        partialRefund: column((order) => order.refund ?? 0),
        code: Int32Array.from(sortedOrders, (order) => codeIndex.get(order.code) ?? -1),
      },
      lines: {
        order: Int32Array.from(lines, (line) => line.order.index),
        product: Int32Array.from(lines, (line) => line.product),
        quantity: Float64Array.from(lines, (line) => line.quantity),
        returned: Float64Array.from(lines, (line) => (line.returned ? line.quantity : 0)),
        listValue: Float64Array.from(lines, (line) => line.listValue),
        discount: Float64Array.from(lines, (line) => line.discount),
        // A cost given on some rows of a product is a better guess for the others than a percentage.
        unitCost: Float64Array.from(lines, (line) =>
          Number.isNaN(line.unitCost) ? (this.lastCost[line.product] ?? NaN) : line.unitCost,
        ),
      },
    };
  }

  /** Orders whose every line was cancelled or skipped are dropped here. */
  private numberOrders(): OrderDraft[] {
    const used = new Set<OrderDraft>();
    for (const { order } of this.lines) used.add(order);
    const sorted = [...used].sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
    sorted.forEach((order, index) => {
      order.index = index;
    });
    return sorted;
  }

  /** Files without a status still show a full return: the refund is as large as the goods were. */
  private markFullRefunds(): void {
    const paid = new Map<OrderDraft, number>();
    for (const { order, listValue, discount } of this.lines) {
      if (order.refund) paid.set(order, (paid.get(order) ?? 0) + Math.max(0, listValue - discount));
    }
    for (const line of this.lines) {
      const { order } = line;
      const goods = paid.get(order);
      if (goods !== undefined && order.refund !== null && order.refund >= goods - (order.discount ?? 0)) line.returned = true;
    }
  }
}
