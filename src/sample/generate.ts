import { type Currency, DEMO_SCALE } from '../domain/assumptions';
import { dayToIso } from '../domain/calendar';
import { type CsvCell, toCsv } from '../domain/csv';
import type { Locale } from '../i18n/locale';
import type { SampleContent } from './content';
import { DEFAULT_CONTENT } from './defaults';
import { sampleOrders, stockAtEnd } from './orders';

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
 * Writes the orders of the sample store as a CSV file. The demo goes through exactly the same reader as a
 * visitor's file, and the same content gives the same orders in both languages.
 */
export function generateSampleCsv(locale: Locale, currency: Currency, content: SampleContent = DEFAULT_CONTENT): string {
  const orders = sampleOrders(content);
  const stock = stockAtEnd(content, orders);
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
        product.cost === null ? '' : money(product.cost),
        order.cancelled ? words.cancelled : returned ? words.returned : words.sold,
        stock.get(product.id) ?? 0,
      ]);
    }
  }
  return toCsv(rows);
}

/** The header row and two example orders, to show a store owner what to fill in. */
export function templateCsv(locale: Locale, currency: Currency): string {
  return generateSampleCsv(locale, currency).split('\r\n').slice(0, 4).join('\r\n');
}
