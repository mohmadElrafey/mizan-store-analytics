import { z } from 'zod';
import { dayFromIso } from '../domain/calendar.js';
import { LAST_DATE, ORDER_STATUSES, SAMPLE_YEAR, type SampleContent } from './content.js';

// Zod otherwise tries to compile its checks with `new Function`, which our content security policy reports.
z.config({ jitless: true });

/** Every rule for what may be saved. The server checks each write with it and the dashboard shows its messages. */
export const COUNTS = { products: 80, campaigns: 12, orders: 200, lines: 10 } as const;
const LONGEST_CAMPAIGN_DAYS = 60;

/** Problems that need words of their own. Limits are described by zod itself (`minimum`, `maximum`). */
export type Problem =
  | 'name'
  | 'sku'
  | 'code'
  | 'date'
  | 'dateRange'
  | 'endBeforeStart'
  | 'tooLong'
  | 'overlap'
  | 'duplicateSku'
  | 'duplicateCode'
  | 'duplicateId'
  | 'noProductShown'
  | 'noLines'
  | 'unknownProduct'
  | 'duplicateLine';
const problem = (name: Problem): Problem => name;

const id = z.int().min(1).max(1_000_000);
const money = z.number().min(0).max(100_000).multipleOf(0.01);
const percent = z.number().min(0).max(100);
/** Starts with a letter or a digit: spreadsheets would run a name that starts with = + - or @. */
const name = z.string().trim().min(2).max(60).regex(/^[\p{L}\p{N}][^\p{Cc}\p{Cf}]*$/u, problem('name'));
const code = z.string().regex(/^[A-Z][A-Z0-9]{2,15}$/, problem('code'));
const date = z.string().refine((text) => dayFromIso(text) !== null, { message: problem('date'), abort: true }).refine((text) => text >= SAMPLE_YEAR.from && text <= LAST_DATE, problem('dateRange'));

const product = z.strictObject({
  id,
  sku: z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,15}$/, problem('sku')),
  en: name,
  ar: name,
  price: money.min(1),
  cost: money.nullable(),
  demand: z.number().min(0.1).max(100),
  bulk: money.max(2000),
  returnPercent: percent,
  seasonBoost: z.number().min(0.1).max(10),
  coverDays: z.int().min(0).max(365),
  hidden: z.boolean(),
});

const campaign = z
  .strictObject({
    id,
    code,
    from: date,
    to: date,
    offPercent: percent.min(1).max(90),
    usePercent: percent,
    busierPercent: z.number().min(-50).max(300),
    hidden: z.boolean(),
  })
  .superRefine(({ from, to }, context) => {
    const days = (dayFromIso(to) ?? 0) - (dayFromIso(from) ?? 0) + 1;
    if (days < 1) context.addIssue({ code: 'custom', path: ['to'], message: problem('endBeforeStart') });
    if (days > LONGEST_CAMPAIGN_DAYS) context.addIssue({ code: 'custom', path: ['to'], message: problem('tooLong') });
  });

const store = z.strictObject({
  ordersPerDay: z.number().min(1).max(25),
  shippingCharged: money.max(1000),
  freeShippingFrom: money,
  welcomeCode: code,
  welcomeOffPercent: percent.max(90),
  welcomeUsePercent: percent,
  assumptions: z.strictObject({
    productCostPercent: percent,
    shippingPerOrder: money.max(300),
    feePercent: percent.max(15),
    returnHandling: money.max(300),
    resellablePercent: percent,
    adsPerMonth: money,
    restockDays: z.int().min(1).max(90),
  }),
});

const order = z.strictObject({
  id,
  day: date,
  status: z.enum(ORDER_STATUSES),
  lines: z
    .array(z.strictObject({ product: id, quantity: z.int().min(1).max(100) }))
    .min(1, problem('noLines'))
    .max(COUNTS.lines),
  code: z.union([z.literal(''), code], problem('code')),
  discount: money,
  shippingCharged: money.max(1000),
  shippingCost: money.max(5000),
});

export const contentSchema: z.ZodType<SampleContent> = z
  .strictObject({
    products: z.array(product).min(1).max(COUNTS.products),
    campaigns: z.array(campaign).max(COUNTS.campaigns),
    store,
    orders: z.array(order).max(COUNTS.orders),
  })
  .superRefine(({ products, campaigns, store: settings, orders }, context) => {
    const report = (path: (string | number)[], message: Problem): void => context.addIssue({ code: 'custom', path, message });
    const unique = <T>(items: readonly T[], read: (item: T) => string | number, at: (index: number) => (string | number)[], message: Problem): void => {
      const seen = new Set<string | number>();
      items.forEach((item, index) => {
        if (seen.has(read(item))) report(at(index), message);
        seen.add(read(item));
      });
    };

    for (const [list, items] of Object.entries({ products, campaigns, orders })) {
      unique<{ id: number }>(items, (item) => item.id, (index) => [list, index, 'id'], problem('duplicateId'));
    }
    unique(products, ({ sku }) => sku, (index) => ['products', index, 'sku'], problem('duplicateSku'));
    if (products.every(({ hidden }) => hidden)) report(['products'], problem('noProductShown'));

    campaigns.forEach((item, index) => {
      if (item.code === settings.welcomeCode) report(['campaigns', index, 'code'], problem('duplicateCode'));
      // One day belongs to one campaign. Both sides are named, so the form of either one shows it.
      if (item.hidden) return;
      const overlaps = campaigns.some((other) => other !== item && !other.hidden && other.from <= item.to && other.to >= item.from);
      if (overlaps) report(['campaigns', index, 'from'], problem('overlap'));
    });
    unique(campaigns, ({ code: text }) => text, (index) => ['campaigns', index, 'code'], problem('duplicateCode'));

    const known = new Set(products.map((item) => item.id));
    orders.forEach(({ lines }, index) => {
      lines.forEach((line, position) => {
        if (!known.has(line.product)) report(['orders', index, 'lines', position, 'product'], problem('unknownProduct'));
      });
      unique(lines, (line) => line.product, (position) => ['orders', index, 'lines', position, 'product'], problem('duplicateLine'));
    });
  });
