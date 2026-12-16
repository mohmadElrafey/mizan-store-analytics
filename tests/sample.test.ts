import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { analyse } from '../src/domain/analysis';
import { carryAssumptions, sampleAssumptions } from '../src/domain/assumptions';
import { dayFromIso, rangeLength } from '../src/domain/calendar';
import { buildLedger } from '../src/domain/ledger';
import { perHundred } from '../src/domain/pnl';
import { inspectFile, readOrders } from '../src/ingest/readFile';
import type { SampleContent, SampleProduct, TypedOrder } from '../src/sample/content';
import { DEFAULT_CONTENT } from '../src/sample/defaults';
import { generateSampleCsv } from '../src/sample/generate';
import { type DraftOrder, sampleOrders } from '../src/sample/orders';
import { createEngine } from '../src/worker/engine';

const copy = (): SampleContent => structuredClone(DEFAULT_CONTENT);
const withProduct = (sku: string, change: Partial<SampleProduct>): SampleContent => ({
  ...copy(),
  products: copy().products.map((product) => (product.sku === sku ? { ...product, ...change } : product)),
});
const typed = (change: Partial<TypedOrder> = {}): TypedOrder => ({
  id: 1,
  day: '2026-11-20',
  status: 'sold',
  lines: [{ product: 1, quantity: 2 }],
  code: '',
  discount: 0,
  shippingCharged: 45,
  shippingCost: 60,
  ...change,
});

async function open(content: SampleContent) {
  const file = new Blob([generateSampleCsv('en', 'EGP', content)]);
  const { mapping, decimalMark, dates, ...format } = await inspectFile(file);
  const { dataset, summary } = await readOrders(file, format, { mapping, decimalMark, dateOrder: dates.order });
  if (!dataset) throw new Error('no sample');
  const assumptions = sampleAssumptions('EGP', content.store.assumptions);
  return { dataset, summary, analysis: analyse(dataset, buildLedger(dataset, assumptions), '13w', assumptions) };
}

/** Orders that are the same as in the original store, wherever they ended up in the list. */
function unchangedShare(content: SampleContent): number {
  const text = ({ day, lines, code, cancelled }: DraftOrder): string => JSON.stringify([day, lines.map(({ product, quantity, returned }) => [product.id, quantity, returned]), code, cancelled]);
  const original = sampleOrders(DEFAULT_CONTENT).map(text);
  const left = new Map<string, number>();
  for (const order of sampleOrders(content).map(text)) left.set(order, (left.get(order) ?? 0) + 1);
  let same = 0;
  for (const order of original) {
    const count = left.get(order) ?? 0;
    if (count > 0) same++;
    left.set(order, count - 1);
  }
  return same / original.length;
}

describe('the original store', () => {
  // Digests of the files the demo produced before it could be edited.
  it.each([
    ['en', 'EGP', '45d50b6ef7c9840bb74a64f7a8088431c9532dd742ee62d6074baafe806fb02e'],
    ['ar', 'EGP', '716ebc3e4dd61cab1210dccf69940787a59df10ef825a8a022009eaed241d955'],
    ['en', 'SAR', 'd727a141e1ef71abc52db7feb8cedebe154773859697ca6a960654aad35b11df'],
  ] as const)('is the same file as ever (%s, %s)', (locale, currency, digest) => {
    const sha = (text: string): string => createHash('sha256').update(text).digest('hex');
    expect(sha(generateSampleCsv(locale, currency))).toBe(digest);
    // A saved copy takes the long way round, and must arrive at the same place.
    expect(sha(generateSampleCsv(locale, currency, copy()))).toBe(digest);
  });

  it('starts visitors from the figures it always had', () => {
    expect(sampleAssumptions('EGP')).toMatchObject({ feePercent: 2.75, shippingPerOrder: 7_500, returnHandling: 8_000, adsPerMonth: 3_900_000, restockDays: 14 });
    expect(sampleAssumptions('SAR')).toMatchObject({ shippingPerOrder: 750, returnHandling: 800, adsPerMonth: 390_000 });
  });
});

describe('one edit', () => {
  it('to a name, a code or the order of the list changes no figure', async () => {
    const before = await open(DEFAULT_CONTENT);
    const renamed = await open(withProduct('LMP-01', { en: 'Reading lamp', sku: 'LAMP-9' }));
    expect(renamed.analysis.current).toEqual(before.analysis.current);
    expect(renamed.dataset.lines).toEqual(before.dataset.lines);

    const reordered = await open({ ...copy(), products: copy().products.reverse() });
    expect(reordered.dataset.lines).toEqual(before.dataset.lines);
  });

  it('to a price keeps every order, and changes what it is worth', async () => {
    const content = withProduct('LMP-01', { price: 1390 });
    expect(unchangedShare(content)).toBe(1);
    const [before, after] = [await open(DEFAULT_CONTENT), await open(content)];
    expect(perHundred(after.analysis.current.pnl).kept).toBeGreaterThan(perHundred(before.analysis.current.pnl).kept);
  });

  it('to the demand for one product leaves nearly all other orders alone', () => {
    expect(unchangedShare(withProduct('MUG-01', { demand: 18 }))).toBeGreaterThan(0.97);
    expect(unchangedShare(withProduct('TRV-01', { hidden: true }))).toBeGreaterThan(0.95);
    const added = copy();
    added.products.push({ ...(added.products[7] as SampleProduct), id: 41, sku: 'NEW-01', demand: 8 });
    expect(unchangedShare(added)).toBeGreaterThan(0.93);
  });

  it('gives a product the share of orders its demand asks for', () => {
    const content = withProduct('MUG-01', { demand: 60 });
    const firsts = sampleOrders(content).filter(({ day }) => day > (dayFromIso('2026-04-01') ?? 0));
    const share = firsts.filter(({ lines }) => lines[0]?.product.sku === 'MUG-01').length / firsts.length;
    const total = content.products.reduce((sum, { demand }) => sum + demand, 0);
    expect(share).toBeCloseTo(60 / total, 1);
  });

  it('to the pace only adds orders, or takes some away', () => {
    const busier = { ...copy(), store: { ...copy().store, ordersPerDay: 11.6 } };
    expect(unchangedShare(busier)).toBe(1);
    expect(sampleOrders(busier).length).toBeGreaterThan(sampleOrders(DEFAULT_CONTENT).length * 1.05);
  });

  it('that hides a product or a discount takes it out of the analysis', async () => {
    const content = withProduct('LMP-01', { hidden: true });
    content.campaigns = content.campaigns.map((campaign) => ({ ...campaign, hidden: campaign.code === 'OCT20' }));
    const { analysis, dataset } = await open(content);
    expect(analysis.products.some(({ key }) => key === 'LMP-01')).toBe(false);
    expect(dataset.codes).not.toContain('OCT20');
  });
});

describe('a store at its limits', () => {
  it('still opens with one product, however bulky', async () => {
    const [lamp] = copy().products;
    const { analysis, summary } = await open({ ...copy(), products: [lamp as SampleProduct] });
    expect(analysis.products).toHaveLength(1);
    expect(summary.used + summary.cancelled).toBe(summary.rows);
  });

  it('opens with the slowest pace and no discounts', async () => {
    const content = { ...copy(), campaigns: [], store: { ...copy().store, ordersPerDay: 1, welcomeUsePercent: 0 } };
    const { analysis } = await open(content);
    expect(analysis.current.orders).toBeGreaterThan(50);
    expect(analysis.discounts).toEqual([]);
  });
});

describe('typed orders', () => {
  it('come on top of the generated ones and change nothing else', async () => {
    const before = await open(DEFAULT_CONTENT);
    const after = await open({ ...copy(), orders: [typed({ code: 'GIFT1', discount: 100 })] });
    expect(after.analysis.current.orders).toBe(before.analysis.current.orders + 1);
    expect(after.dataset.range).toEqual(before.dataset.range);
    expect(after.analysis.discounts.find(({ code }) => code === 'GIFT1')?.given).toBe(10_000);
    expect(after.analysis.current.pnl.goods).toBe(before.analysis.current.pnl.goods + 2 * 129_000);
  });

  it('count as returned or not at all, by their status', async () => {
    const base = await open(DEFAULT_CONTENT);
    const lamp = (store: Awaited<ReturnType<typeof open>>) => store.analysis.products.find(({ key }) => key === 'LMP-01');
    const returned = await open({ ...copy(), orders: [typed({ status: 'returned' })] });
    expect(lamp(returned)?.returnedUnits).toBe((lamp(base)?.returnedUnits ?? 0) + 2);
    const cancelled = await open({ ...copy(), orders: [typed({ status: 'cancelled' })] });
    expect(cancelled.analysis.current).toEqual(base.analysis.current);
  });

  it('after the last day stretch the year, with the store trading on', async () => {
    const before = await open(DEFAULT_CONTENT);
    const { dataset, analysis } = await open({ ...copy(), orders: [typed({ day: '2026-12-16' })] });
    expect(dataset.range).toEqual({ from: dayFromIso('2025-12-01'), to: dayFromIso('2026-12-16') });
    // The default period ends on the new last day, and its last weeks are as busy as ever.
    expect(analysis.current.range.to).toBe(dayFromIso('2026-12-16'));
    expect(rangeLength(analysis.current.range)).toBe(91);
    expect(analysis.trend.points.at(-1)?.orders).toBeGreaterThan(40);
    // So the shelves still last as long as planned: the coffee pot runs out in six days.
    const pot = analysis.products.find(({ key }) => key === 'COF-02');
    expect(Math.round(pot?.stock?.coverDays ?? 0)).toBe(6);
    // Days that were already there keep their orders.
    const until = before.dataset.orders.day.length;
    expect([...dataset.orders.day.slice(0, until)]).toEqual([...before.dataset.orders.day]);
  });

  it('lose the lines of a hidden product, and go when nothing is left', () => {
    const content = withProduct('LMP-01', { hidden: true });
    content.orders = [typed(), typed({ id: 2, discount: 5_000, lines: [{ product: 1, quantity: 1 }, { product: 8, quantity: 1 }] })];
    const last = sampleOrders(content).filter(({ id }) => id > 900_000);
    expect(last).toHaveLength(1);
    expect(last[0]?.lines.map(({ product }) => product.sku)).toEqual(['MUG-01']);
    expect(last[0]?.discount).toBe(185);
  });
});

describe('new starting figures', () => {
  it('move the panel, but not what the visitor has set', () => {
    const before = sampleAssumptions('EGP');
    const after = sampleAssumptions('EGP', { ...DEFAULT_CONTENT.store.assumptions, feePercent: 3, adsPerMonth: 50_000 });
    const visitor = { ...before, adsPerMonth: 1_000_000, overrideCost: true };
    expect(carryAssumptions(visitor, before, after)).toEqual({ ...after, adsPerMonth: 1_000_000, overrideCost: true });
    expect(carryAssumptions(before, before, after)).toEqual(after);
  });
});

describe('the worker', () => {
  const context = { signal: new AbortController().signal, progress: () => undefined };

  it('lets a file opened in the meantime win over a slower sample', async () => {
    const engine = createEngine();
    const file = new Blob(['Date,Product,Price\n2026-01-01,Mine,10\n']);
    const { mapping, decimalMark, dates, ...format } = await engine.inspect({ file, forced: {} }, context);
    const sample = engine.loadSample({ locale: 'en', currency: 'EGP', content: copy() }, context);
    const imported = await engine.importFile({ file, format, options: { mapping, decimalMark, dateOrder: dates.order } }, context);
    expect(imported.info?.orders).toBe(1);
    expect(await sample).toBeNull();
    const { products } = await engine.analyse({ assumptions: sampleAssumptions('EGP'), period: 'all' }, context);
    expect(products.map(({ name }) => name)).toEqual(['Mine']);
  });
});
