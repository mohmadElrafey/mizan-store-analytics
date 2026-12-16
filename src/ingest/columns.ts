import { parseDate } from './dates';
import { parseMoney } from './numbers';
import { foldText } from './text';

export const FIELDS = [
  'orderId',
  'date',
  'product',
  'sku',
  'quantity',
  'unitPrice',
  'lineTotal',
  'lineDiscount',
  'orderDiscount',
  'discountCode',
  'shippingCharged',
  'shippingCost',
  'fee',
  'unitCost',
  'status',
  'refund',
  'stock',
] as const;
export type Field = (typeof FIELDS)[number];
/** Column index for each field that the file has. */
export type Mapping = Partial<Record<Field, number>>;

type Kind = 'text' | 'money' | 'date';

interface FieldRule {
  kind: Kind;
  /** Folded header names, most specific first. Shopify, Salla and Zid wording, then generic ones. */
  names: readonly string[];
}

export const FIELD_RULES: Record<Field, FieldRule> = {
  orderId: {
    kind: 'text',
    names: ['order id', 'order number', 'order no', 'order name', 'رقم الطلب', 'رقم الاوردر', 'معرف الطلب', 'order', 'الطلب', 'name', 'id'],
  },
  date: {
    kind: 'date',
    names: ['created at', 'order date', 'تاريخ الطلب', 'تاريخ الانشاء', 'تاريخ الاوردر', 'date', 'التاريخ', 'paid at', 'day', 'اليوم'],
  },
  product: {
    kind: 'text',
    names: ['lineitem name', 'line item name', 'product name', 'item name', 'product title', 'اسم المنتج', 'اسم الصنف', 'product', 'item', 'المنتج', 'الصنف', 'title'],
  },
  sku: {
    kind: 'text',
    names: ['lineitem sku', 'line item sku', 'product sku', 'sku', 'رمز المنتج', 'رمز التخزين', 'كود المنتج', 'كود الصنف', 'barcode', 'الباركود', 'product code'],
  },
  quantity: {
    kind: 'money',
    names: ['lineitem quantity', 'line item quantity', 'quantity', 'qty', 'الكميه', 'كميه المنتج', 'الكميه المطلوبه', 'units', 'pieces', 'العدد', 'عدد القطع'],
  },
  unitPrice: {
    kind: 'money',
    names: ['lineitem price', 'line item price', 'unit price', 'item price', 'product price', 'list price', 'سعر المنتج', 'سعر الوحده', 'سعر القطعه', 'price', 'السعر'],
  },
  lineTotal: {
    kind: 'money',
    names: ['line total', 'item total', 'lineitem total', 'اجمالي المنتج', 'اجمالي الصنف', 'اجمالي السطر', 'amount', 'المبلغ'],
  },
  lineDiscount: {
    kind: 'money',
    names: ['lineitem discount', 'line item discount', 'item discount', 'line discount', 'خصم المنتج', 'خصم الصنف'],
  },
  orderDiscount: {
    kind: 'money',
    names: ['discount amount', 'order discount', 'total discount', 'discount total', 'خصم الطلب', 'قيمه الخصم', 'مبلغ الخصم', 'اجمالي الخصم', 'discount', 'الخصم', 'خصم'],
  },
  discountCode: {
    kind: 'text',
    names: ['discount code', 'coupon code', 'promo code', 'voucher', 'كود الخصم', 'كوبون الخصم', 'رمز الخصم', 'coupon', 'كوبون', 'الكوبون', 'قسيمه التخفيض'],
  },
  shippingCharged: {
    kind: 'money',
    names: ['shipping paid by customer', 'shipping charged', 'shipping price', 'shipping fee', 'رسوم الشحن', 'الشحن علي العميل', 'الشحن المدفوع من العميل', 'shipping', 'delivery fee', 'الشحن', 'رسوم التوصيل'],
  },
  shippingCost: {
    kind: 'money',
    names: ['shipping cost', 'courier cost', 'carrier cost', 'delivery cost', 'تكلفه الشحن', 'تكلفه التوصيل', 'حساب شركه الشحن', 'تكلفه شركه الشحن'],
  },
  fee: {
    kind: 'money',
    names: ['payment fee', 'transaction fee', 'gateway fee', 'payment fees', 'رسوم الدفع', 'عموله الدفع', 'رسوم بوابه الدفع', 'عموله'],
  },
  unitCost: {
    kind: 'money',
    names: ['cost per item', 'unit cost', 'product cost', 'item cost', 'cost price', 'سعر التكلفه', 'تكلفه المنتج', 'تكلفه الوحده', 'تكلفه القطعه', 'cogs', 'cost', 'التكلفه'],
  },
  status: {
    kind: 'text',
    names: ['item status', 'line status', 'order status', 'financial status', 'حاله المنتج', 'حاله الطلب', 'حاله الاوردر', 'status', 'الحاله'],
  },
  refund: {
    kind: 'money',
    names: ['refunded amount', 'refund amount', 'amount refunded', 'المبلغ المسترد', 'المبلغ المسترجع', 'refund'],
  },
  stock: {
    kind: 'money',
    names: ['stock', 'inventory', 'stock on hand', 'available quantity', 'in stock', 'المخزون', 'الكميه المتوفره', 'الكميه المتاحه', 'رصيد المخزون'],
  },
};

/** Higher is better; 0 is no match. Earlier names are more specific, so they win ties. */
function headerScore(header: string, names: readonly string[]): number {
  const exact = names.indexOf(header);
  if (exact >= 0) return 1000 - exact;
  // Short generic words ("id", "name", "order") only count as a whole header, never inside a longer one.
  const inside = names.findIndex((name) => name.includes(' ') && ` ${header} `.includes(` ${name} `));
  return inside >= 0 ? 500 - inside : 0;
}

function looksRight(kind: Kind, samples: readonly string[]): boolean {
  const filled = samples.filter((sample) => sample.trim() !== '');
  if (filled.length === 0 || kind === 'text') return true;
  const read = kind === 'date' ? (text: string) => parseDate(text, 'dmy') ?? parseDate(text, 'mdy') : (text: string) => parseMoney(text);
  return filled.filter((sample) => read(sample) !== null).length / filled.length >= 0.6;
}

/** Matches headers to fields, best match first, each column used once, and checks the values agree. */
export function detectMapping(headers: readonly string[], rows: readonly (readonly string[])[]): Mapping {
  const folded = headers.map(foldText);
  const candidates = FIELDS.flatMap((field) =>
    folded.map((header, column) => ({ field, column, score: headerScore(header, FIELD_RULES[field].names) })),
  )
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);

  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const { field, column } of candidates) {
    if (mapping[field] !== undefined || used.has(column)) continue;
    const samples = rows.slice(0, 50).map((row) => row[column] ?? '');
    if (!looksRight(FIELD_RULES[field].kind, samples)) continue;
    mapping[field] = column;
    used.add(column);
  }
  // A unit price makes the line total redundant, and "amount" is too often the order total.
  if (mapping.unitPrice !== undefined) delete mapping.lineTotal;
  return mapping;
}

export type MissingField = 'date' | 'product' | 'price';

export function missingFields(mapping: Mapping): MissingField[] {
  const missing: MissingField[] = [];
  if (mapping.date === undefined) missing.push('date');
  if (mapping.product === undefined && mapping.sku === undefined) missing.push('product');
  if (mapping.unitPrice === undefined && mapping.lineTotal === undefined) missing.push('price');
  return missing;
}
