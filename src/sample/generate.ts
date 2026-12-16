import { type Currency, DEMO_SCALE } from '../domain/assumptions';
import { dayFromYmd, dayToDate, dayToIso, inRange } from '../domain/calendar';
import { type CsvCell, toCsv } from '../domain/csv';
import type { Locale } from '../i18n/locale';
import { CATALOGUE, type SampleProduct } from './catalogue';
import { createRandom, type Random } from './random';

const day = (year: number, month: number, date: number): number => dayFromYmd(year, month, date) ?? 0;

/** Twelve whole months, ending shortly before this demo was made. */
export const SAMPLE_RANGE = { from: day(2025, 12, 1), to: day(2026, 11, 30) };

interface Campaign {
  code: string;
  from: number;
  to: number;
  /** Discount as a share of the basket. */
  off: number;
  /** Share of orders that use the code. */
  use: number;
  /** How much busier the store gets. */
  lift: number;
}

const CAMPAIGNS: readonly Campaign[] = [
  { code: 'RAMADAN10', from: day(2026, 2, 16), to: day(2026, 3, 8), off: 0.1, use: 0.5, lift: 1.15 },
  // Gives away a fifth of the price to people who were buying anyway.
  { code: 'OCT20', from: day(2026, 10, 4), to: day(2026, 10, 20), off: 0.2, use: 0.74, lift: 1.06 },
  { code: 'WHITE15', from: day(2026, 11, 23), to: day(2026, 11, 28), off: 0.15, use: 0.7, lift: 3.1 },
];
const STANDING_OFFER = { code: 'HELLO5', off: 0.05, use: 0.07 };

const RAMADAN_SEASON = { from: day(2026, 2, 5), to: day(2026, 3, 18) };
const ORDERS_PER_DAY = 10.6;

const FREE_SHIPPING_FROM = 1200;
const SHIPPING_CHARGED = 45;
const COURIER_ZONES: readonly number[] = [52, 60, 60, 78];

interface DraftLine {
  product: SampleProduct;
  quantity: number;
  returned: boolean;
}

interface DraftOrder {
  id: number;
  day: number;
  lines: DraftLine[];
  cancelled: boolean;
  code: string;
  discount: number;
  shippingCharged: number;
  shippingCost: number;
}

interface Wording {
  headers: readonly string[];
  sold: string;
  returned: string;
  cancelled: string;
}

const WORDING: Record<Locale, Wording> = {
  en: {
    headers: ['Order ID', 'Order date', 'SKU', 'Product name', 'Quantity', 'Unit price', 'Discount code', 'Order discount', 'Shipping paid by customer', 'Shipping cost', 'Unit cost', 'Item status', 'Stock'],
    sold: 'Delivered',
    returned: 'Returned',
    cancelled: 'Cancelled',
  },
  ar: {
    headers: ['رقم الطلب', 'تاريخ الطلب', 'رمز المنتج', 'اسم المنتج', 'الكمية', 'سعر الوحدة', 'كود الخصم', 'خصم الطلب', 'الشحن المدفوع من العميل', 'تكلفة الشحن', 'تكلفة الوحدة', 'حالة المنتج', 'المخزون'],
    sold: 'تم التوصيل',
    returned: 'مرتجع',
    cancelled: 'ملغي',
  },
};

/**
 * Writes a year of orders as a CSV file. The demo goes through exactly the same reader as a visitor's
 * file, and the same seed gives the same orders in both languages.
 */
export function generateSampleCsv(locale: Locale, currency: Currency): string {
  const orders = generateOrders(createRandom(20261130));
  const stock = stockAtEnd(orders);
  const words = WORDING[locale];
  const money = (pounds: number): number => Math.round(pounds * DEMO_SCALE[currency] * 100) / 100;

  const rows: CsvCell[][] = [[...words.headers]];
  for (const order of orders) {
    for (const { product, quantity, returned } of order.lines) {
      rows.push([
        order.id,
        dayToIso(order.day),
        product.sku,
        product[locale],
        quantity,
        money(product.price),
        order.code,
        money(order.discount),
        money(order.shippingCharged),
        money(order.shippingCost),
        product.costUnknown ? '' : money(product.cost),
        order.cancelled ? words.cancelled : returned ? words.returned : words.sold,
        stock.get(product) ?? 0,
      ]);
    }
  }
  return toCsv(rows);
}

/** The header row and two example orders, to show a store owner what to fill in. */
export function templateCsv(locale: Locale, currency: Currency): string {
  return generateSampleCsv(locale, currency).split('\r\n').slice(0, 4).join('\r\n');
}

function generateOrders(random: Random): DraftOrder[] {
  const orders: DraftOrder[] = [];
  for (let today = SAMPLE_RANGE.from; today <= SAMPLE_RANGE.to; today++) {
    const campaign = CAMPAIGNS.find((candidate) => inRange(today, candidate));
    const count = random.poisson(ORDERS_PER_DAY * busyness(today) * (campaign?.lift ?? 1));
    for (let i = 0; i < count; i++) orders.push(generateOrder(random, 10_001 + orders.length, today, campaign));
  }
  return orders;
}

function busyness(today: number): number {
  const weekday = dayToDate(today).getUTCDay();
  const weekend = weekday === 4 || weekday === 5 ? 1.2 : 0.93;
  const growth = 1 + (0.16 * (today - SAMPLE_RANGE.from)) / 365;
  return weekend * growth * (inRange(today, RAMADAN_SEASON) ? 1.75 : 1);
}

function generateOrder(random: Random, id: number, today: number, campaign: Campaign | undefined): DraftOrder {
  const ramadan = inRange(today, RAMADAN_SEASON);
  const weight = (product: SampleProduct): number => product.demand * (ramadan ? (product.ramadan ?? 1) : 1);

  const first = random.pick(CATALOGUE, weight);
  const chosen = new Set([first]);
  // People rarely add a mug to a floor lamp; small things travel together.
  while (random.chance(first.bulk && first.bulk > 100 ? 0.08 : 0.4) && chosen.size < 4) {
    const extra = random.pick(CATALOGUE, (product) => (product.bulk && product.bulk > 50 ? 0 : weight(product)));
    chosen.add(extra);
  }
  const lines = [...chosen].map((product) => ({
    product,
    quantity: product.price < 400 && random.chance(0.22) ? 2 : 1,
    returned: random.chance(product.returnRate ?? 0.035),
  }));

  const goods = lines.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
  const offer = campaign && random.chance(campaign.use) ? campaign : random.chance(STANDING_OFFER.use) ? STANDING_OFFER : null;
  const discount = offer ? Math.round(goods * offer.off) : 0;
  return {
    id,
    day: today,
    lines,
    cancelled: random.chance(0.03),
    code: offer?.code ?? '',
    discount,
    shippingCharged: goods - discount >= FREE_SHIPPING_FROM ? 0 : SHIPPING_CHARGED,
    shippingCost: random.pick(COURIER_ZONES, () => 1) + Math.max(...lines.map(({ product }) => product.bulk ?? 0)),
  };
}

/** Sets each shelf to last the planned number of days at the speed of the last four weeks. */
function stockAtEnd(orders: readonly DraftOrder[]): Map<SampleProduct, number> {
  const recent = new Map<SampleProduct, number>();
  for (const order of orders) {
    if (order.cancelled || order.day <= SAMPLE_RANGE.to - 28) continue;
    for (const { product, quantity, returned } of order.lines) {
      if (!returned) recent.set(product, (recent.get(product) ?? 0) + quantity);
    }
  }
  return new Map(
    CATALOGUE.map((product) => [product, Math.round(((recent.get(product) ?? 0) / 28) * (product.cover ?? 40))]),
  );
}
