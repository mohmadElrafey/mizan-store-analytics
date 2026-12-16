import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findMistakes, type Mistake, nextId, withItem, withoutItem, withProductMoved } from '../src/admin/edit';
import { ORIGINAL, POLL_MS, sampleToOpen, watchSample } from '../src/app/sampleContent';
import type { Campaign, SampleContent, SampleProduct, SampleVersion, TypedOrder } from '../src/sample/content';
import { DEFAULT_CONTENT } from '../src/sample/defaults';
import { contentSchema, COUNTS } from '../src/sample/schema';

const content = (): SampleContent => structuredClone(DEFAULT_CONTENT);
const order: TypedOrder = { id: 1, day: '2026-11-20', status: 'sold', lines: [{ product: 1, quantity: 1 }], code: '', discount: 0, shippingCharged: 45, shippingCost: 60 };
const productWith = (change: Partial<SampleProduct>): SampleContent => withItem(content(), 'products', { ...(DEFAULT_CONTENT.products[1] as SampleProduct), ...change });
const campaignWith = (change: Partial<Campaign>): SampleContent => withItem(content(), 'campaigns', { ...(DEFAULT_CONTENT.campaigns[1] as Campaign), ...change });

describe('the rules for what may be saved', () => {
  it('accept the original store, and one filled to every limit', () => {
    expect(contentSchema.parse(DEFAULT_CONTENT)).toEqual(DEFAULT_CONTENT);
    const full = content();
    const [first] = full.products;
    full.products = Array.from({ length: COUNTS.products }, (_, i) => ({ ...(first as SampleProduct), id: i + 1, sku: `SKU-${i}`, en: 'n'.repeat(60), ar: 'م'.repeat(60) }));
    full.orders = Array.from({ length: COUNTS.orders }, (_, i) => ({ ...order, id: i + 1, code: 'A'.repeat(16), discount: 12_345.67, lines: Array.from({ length: COUNTS.lines }, (__, line) => ({ product: line + 1, quantity: 100 })) }));
    expect(contentSchema.safeParse(full).success).toBe(true);
    // The server refuses bodies over 300,000 bytes, so a full store has to fit.
    expect(new TextEncoder().encode(JSON.stringify(full)).byteLength).toBeLessThan(280_000);
  });

  it.each<[string, SampleContent, (string | number)[], Record<string, Mistake>]>([
    ['a price of nothing', productWith({ price: 0 }), ['products', 1], { price: { limit: 'atLeast', value: 1 } }],
    ['no price at all', productWith({ price: NaN }), ['products', 1], { price: { limit: 'number', value: 0 } }],
    ['a third decimal', productWith({ cost: 1.005 }), ['products', 1], { cost: { limit: 'decimals', value: 0 } }],
    ['half a day of stock', productWith({ coverDays: 1.5 }), ['products', 1], { coverDays: { limit: 'whole', value: 0 } }],
    ['more than all returned', productWith({ returnPercent: 101 }), ['products', 1], { returnPercent: { limit: 'atMost', value: 100 } }],
    ['a name a spreadsheet would run', productWith({ en: '=SUM(A1)' }), ['products', 1], { en: { problem: 'name' } }],
    ['a short name', productWith({ ar: 'م' }), ['products', 1], { ar: { limit: 'shortest', value: 2 } }],
    ['a code with spaces', productWith({ sku: 'LMP 01' }), ['products', 1], { sku: { problem: 'sku' } }],
    ['the code of another product', productWith({ sku: 'LMP-01' }), ['products', 1], { sku: { problem: 'duplicateSku' } }],
    ['a day that does not exist', campaignWith({ from: '2026-02-30' }), ['campaigns', 1], { from: { problem: 'date' } }],
    ['a day before the store opened', campaignWith({ from: '2025-11-30', to: '2025-12-02' }), ['campaigns', 1], { from: { problem: 'dateRange' } }],
    ['an end before the start', campaignWith({ to: '2026-10-01' }), ['campaigns', 1], { to: { problem: 'endBeforeStart' } }],
    ['a discount for three months', campaignWith({ from: '2026-04-01', to: '2026-06-30' }), ['campaigns', 1], { to: { problem: 'tooLong' } }],
    ['two discounts on one day', campaignWith({ from: '2026-11-20', to: '2026-11-23' }), ['campaigns', 1], { from: { problem: 'overlap' } }],
    ['the code that works all year', campaignWith({ code: 'HELLO5' }), ['campaigns', 1], { code: { problem: 'duplicateCode' } }],
    ['an order of nothing', { ...content(), orders: [{ ...order, lines: [] }] }, ['orders', 0], { lines: { problem: 'noLines' } }],
    ['an order for a product that is gone', { ...content(), orders: [{ ...order, lines: [{ product: 99, quantity: 1 }] }] }, ['orders', 0], { 'lines.0.product': { problem: 'unknownProduct' } }],
    ['a fee over the limit', { ...content(), store: { ...content().store, assumptions: { ...content().store.assumptions, feePercent: 16 } } }, ['store'], { 'assumptions.feePercent': { limit: 'atMost', value: 15 } }],
  ])('name the field for %s', (_, changed, part, fields) => {
    expect(findMistakes(changed, part)).toEqual({ fields, other: null });
  });

  it('allow a hidden discount to share days', () => {
    expect(contentSchema.safeParse(campaignWith({ from: '2026-11-20', to: '2026-11-23', hidden: true })).success).toBe(true);
  });

  it('explain what no field can show', () => {
    const hidden = { ...content(), products: content().products.map((product) => ({ ...product, hidden: true })) };
    expect(findMistakes(hidden, ['products', 0])).toEqual({ fields: {}, other: { problem: 'noProductShown' } });
  });

  it('refuse fields nobody asked for', () => {
    expect(contentSchema.safeParse({ ...content(), html: '<b>' }).success).toBe(false);
  });
});

describe('editing a list', () => {
  it('replaces by id, adds at the end, removes, and never reuses an original id', () => {
    const added = withItem(content(), 'products', { ...(content().products[0] as SampleProduct), id: nextId(content(), 'products'), sku: 'NEW-01' });
    expect(added.products.at(-1)?.id).toBe(41);
    expect(withItem(added, 'products', { ...(added.products[0] as SampleProduct), price: 5 }).products).toHaveLength(41);
    expect(nextId(withoutItem(content(), 'products', 40), 'products')).toBe(41);
  });

  it('moves one step and stops at the ends', () => {
    const ids = ({ products }: SampleContent): number[] => products.slice(0, 3).map(({ id }) => id);
    expect(ids(withProductMoved(content(), 2, -1))).toEqual([2, 1, 3]);
    expect(ids(withProductMoved(content(), 1, 1))).toEqual([2, 1, 3]);
    expect(ids(withProductMoved(content(), 1, -1))).toEqual([1, 2, 3]);
  });
});

describe('an open page', () => {
  const saved: SampleVersion = { version: 3, content: null };
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  beforeEach(() => {
    vi.useFakeTimers();
    page.visibilityState = 'visible';
    vi.stubGlobal('document', page);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens with the saved store, or the original when the server fails or is slow', async () => {
    expect(await sampleToOpen(async () => saved)).toBe(saved);
    expect(await sampleToOpen(() => Promise.reject(new Error('down')))).toBe(ORIGINAL);
    const slow = sampleToOpen(() => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await slow).toBe(ORIGINAL);
  });

  it('hears about a save within seconds, and stops asking when told to', async () => {
    const read = vi.fn(async () => saved);
    const heard = vi.fn();
    const stop = watchSample(heard, read);
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(heard).toHaveBeenCalledWith(saved);
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(read).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(POLL_MS * 5);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('asks less often while the server is down', async () => {
    const read = vi.fn(() => Promise.reject(new Error('down')));
    const stop = watchSample(() => undefined, read);
    await vi.advanceTimersByTimeAsync(POLL_MS * 15);
    expect(read).toHaveBeenCalledTimes(4);
    stop();
  });

  it('is quiet in the background and asks at once when it comes back', async () => {
    const read = vi.fn(async () => saved);
    const stop = watchSample(() => undefined, read);
    page.visibilityState = 'hidden';
    await vi.advanceTimersByTimeAsync(POLL_MS * 10);
    expect(read).not.toHaveBeenCalled();
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(1);
    stop();
  });
});
