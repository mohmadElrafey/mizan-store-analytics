import { describe, expect, it } from 'vitest';
import { analyse } from '../src/domain/analysis';
import { sampleAssumptions } from '../src/domain/assumptions';
import { describeDataset } from '../src/domain/coverage';
import { toCsv } from '../src/domain/csv';
import { buildLedger } from '../src/domain/ledger';
import { keptRate, salesOf } from '../src/domain/pnl';
import { type Format, inspectFile, readOrders } from '../src/ingest/readFile';
import { generateSampleCsv, templateCsv } from '../src/sample/generate';
import { reconciles } from './helpers';

async function load(content: BlobPart, forced: Partial<Format> = {}) {
  const file = new Blob([content]);
  const inspection = await inspectFile(file, forced);
  const { mapping, decimalMark, dates } = inspection;
  const result = await readOrders(file, inspection, { mapping, decimalMark, dateOrder: dates.order });
  return { inspection, ...result };
}

describe('reading a file', () => {
  it('takes order-level amounts once, repeated on every row or given on the first only', async () => {
    const header = 'Order ID,Date,Product,Price,Shipping cost,Order discount';
    const repeated = await load(`${header}\n1,2026-01-01,A,100,50,10\n1,2026-01-01,B,200,50,10`);
    const firstOnly = await load(`${header}\n1,2026-01-01,A,100,50,10\n1,,B,200,,`);
    for (const { dataset, summary } of [repeated, firstOnly]) {
      expect(summary).toMatchObject({ orders: 1, used: 2 });
      expect([...(dataset?.orders.shippingCost ?? [])]).toEqual([5000]);
      expect([...(dataset?.orders.discount ?? [])]).toEqual([1000]);
    }
  });

  it('groups the rows of one order even when they are far apart', async () => {
    const { dataset } = await load('Order ID,Date,Product,Price\n1,2026-01-02,A,10\n2,2026-01-01,B,20\n1,2026-01-02,C,30');
    expect([...(dataset?.lines.order ?? [])]).toEqual([0, 1, 1]);
    expect([...(dataset?.lines.listValue ?? [])]).toEqual([2000, 1000, 3000]);
  });

  it('explains every row it leaves out', async () => {
    const { summary, skipped, dataset } = await load(
      [
        'Order ID,Date,Product,Quantity,Price,Status',
        '1,2026-01-01,A,1,100,Delivered',
        '2,,A,1,100,Delivered',
        '3,soon,A,1,100,Delivered',
        '4,2026-01-01,,1,100,Delivered',
        '5,2026-01-01,A,0,100,Delivered',
        '6,2026-01-01,A,1,,Delivered',
        '7,2026-01-01,A,1,call us,Delivered',
        '8,2026-01-01,A,1,100,Cancelled',
        '9,2026-01-01,A,,100,On the moon',
      ].join('\n'),
    );
    expect(summary.skipped).toEqual({ noDate: 1, badDate: 1, noProduct: 1, badQuantity: 1, noPrice: 1, badPrice: 1 });
    expect(skipped.map(({ row, problem }) => [row, problem])).toEqual([[3, 'noDate'], [4, 'badDate'], [5, 'noProduct'], [6, 'badQuantity'], [7, 'noPrice'], [8, 'badPrice']]);
    expect(summary).toMatchObject({ rows: 9, used: 2, cancelled: 1, orders: 2, unknownStatuses: [{ text: 'On the moon', rows: 1 }] });
    expect(dataset?.lines.order.length).toBe(2);
  });

  it('reads Windows-1256 with Arabic digits and semicolons', async () => {
    // Header "التاريخ;المنتج;السعر", one row "٠٥/٠١/2026;قهوة;12,50" with Latin digits (1256 has no Arabic ones).
    const bytes = Uint8Array.from([
      0xc7, 0xe1, 0xca, 0xc7, 0xd1, 0xed, 0xce, 0x3b, 0xc7, 0xe1, 0xe3, 0xe4, 0xca, 0xcc, 0x3b, 0xc7, 0xe1, 0xd3, 0xda, 0xd1, 0x0a,
      ...new TextEncoder().encode('15/01/2026;'), 0xde, 0xe5, 0xe6, 0xc9, ...new TextEncoder().encode(';12,50\n'),
    ]);
    const { dataset, inspection } = await load(bytes);
    expect(inspection).toMatchObject({ encoding: 'windows-1256', delimiter: ';', decimalMark: ',' });
    expect(dataset?.products[0]?.name).toBe('قهوة');
    expect(dataset?.lines.listValue[0]).toBe(1250);
  });

  it('treats a refund of the whole order as a return, a smaller one as money back', async () => {
    const { dataset } = await load('Name,Created at,Lineitem name,Lineitem quantity,Lineitem price,Refunded Amount\n#1,2026-01-01,A,2,50,100\n#2,2026-01-01,A,2,50,30');
    expect([...(dataset?.lines.returned ?? [])]).toEqual([2, 0]);
  });

  it('uses a known cost for the other rows of the same product', async () => {
    const { dataset } = await load('Date,Product,Price,Cost\n2026-01-01,A,10,\n2026-01-02,A,10,4\n2026-01-03,B,10,');
    expect([...(dataset?.lines.unitCost ?? [])]).toEqual([400, 400, NaN]);
    expect(dataset && describeDataset(dataset).cost).toEqual({ known: 1, total: 2 });
  });

  it.each(['', '\n\n', 'Date,Product,Price', 'Date,Product,Price\n,,\n', '\u0000\u0001\u0002'])('finds nothing in %j without failing', async (content) => {
    expect((await load(content)).dataset).toBeNull();
  });

  it('names the row of a quote that never closes instead of calling the file empty', async () => {
    await expect(inspectFile(new Blob(['Date,Product,Price\n2026-01-01,"Mug,10\n2026-01-02,Cup,20']))).rejects.toMatchObject({ row: 2 });
  });

  it('refuses a file with more columns than the page could show', async () => {
    const wide = (columns: number): Blob => new Blob([`Date,Product,Price${',x'.repeat(columns - 3)}\n2026-01-01,Mug,10${','.repeat(columns - 3)}\n`]);
    await expect(inspectFile(wide(1000))).resolves.toMatchObject({ mapping: { date: 0, product: 1, unitPrice: 2 } });
    await expect(inspectFile(wide(1001))).rejects.toThrow('1001 columns');
  });

  it('stops when asked to', async () => {
    const controller = new AbortController();
    controller.abort();
    const file = new Blob([generateSampleCsv('en', 'EGP')]);
    const inspection = await inspectFile(file);
    const options = { mapping: inspection.mapping, decimalMark: inspection.decimalMark, dateOrder: inspection.dates.order };
    await expect(readOrders(file, inspection, options, { signal: controller.signal })).rejects.toThrow();
  });

  it('lets other tasks in while it reads, so a cancel sent halfway arrives', async () => {
    const sample = generateSampleCsv('en', 'EGP');
    const rows = sample.slice(sample.indexOf('\n') + 1);
    const file = new Blob([sample, ...Array<string>(30).fill(rows)]);
    const { mapping, decimalMark, dates, ...format } = await inspectFile(file);
    const controller = new AbortController();
    let reached = 0;
    const reading = readOrders(file, format, { mapping, decimalMark, dateOrder: dates.order }, { signal: controller.signal, onProgress: (fraction) => (reached = fraction) });
    setTimeout(() => controller.abort(), 0);
    await expect(reading).rejects.toThrow();
    expect(reached).toBeLessThan(1);
  });
});

describe('CSV export', () => {
  it('defuses formulas in text and leaves numbers alone', () => {
    const csv = toCsv([['=HYPERLINK("http://x")', '+1', '-2', '@SUM(A1)', '\t=1', ' =1', 'Mug', -5, null]]);
    expect(csv).toBe(`\ufeff"'=HYPERLINK(""http://x"")",'+1,'-2,'@SUM(A1),"'\t'=1",' =1,Mug,-5,\r\n`);
  });

  // With an Arabic or European Windows, Excel splits on semicolons and ends rows at line breaks inside this
  // file's quotes, so the middle of a text can become a cell of its own.
  it.each([
    ['Ali;=1+1;x', "Ali;'=1+1;x"],
    ['Ali;"=1+1;x', "Ali;'\"=1+1;x"],
    ['Ali; @SUM(A1)', "Ali;' @SUM(A1)"],
    ['Ali\t=1+1', "Ali\t'=1+1"],
    ['Ali\r\n=1+1', "Ali\r\n'=1+1"],
    ['Mug; large, 2+1 free', 'Mug; large, 2+1 free'],
  ])('defuses a formula hidden after a separator in %j', (text, expected) => {
    expect(toCsv([[text]])).toBe(`\ufeff"${expected.replaceAll('"', '""')}"\r\n`);
  });

  it('writes a very long text without stalling', () => {
    const started = performance.now();
    toCsv([['\t'.repeat(100_000), ' '.repeat(100_000), ';'.repeat(100_000)]]);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('the sample store', () => {
  it.each(['en', 'ar'] as const)('goes through the importer without a single problem (%s)', async (locale) => {
    const { summary, inspection } = await load(generateSampleCsv(locale, 'EGP'));
    expect(summary.used + summary.cancelled).toBe(summary.rows);
    expect(summary.unknownStatuses).toEqual([]);
    expect(summary.orders).toBeGreaterThan(4000);
    expect(summary.products).toBe(40);
    expect(Object.keys(inspection.mapping)).toHaveLength(inspection.headers.length);
  });

  it('is the same store in both languages', async () => {
    const [en, ar] = await Promise.all([load(generateSampleCsv('en', 'EGP')), load(generateSampleCsv('ar', 'EGP'))]);
    expect(ar.dataset?.lines).toEqual(en.dataset?.lines);
  });

  it('contains the stories it was made to tell', async () => {
    const { dataset } = await load(generateSampleCsv('en', 'EGP'));
    if (!dataset) throw new Error('no sample');
    const assumptions = sampleAssumptions('EGP');
    const result = analyse(dataset, buildLedger(dataset, assumptions), '13w', assumptions);
    const product = (key: string) => result.products.find((candidate) => candidate.key === key);

    expect(reconciles(result.current.pnl)).toBe(true);
    const bySales = [...result.products].sort((a, b) => salesOf(b.pnl) - salesOf(a.pnl));
    expect(bySales[0]?.key).toBe('LMP-01');
    expect(product('LMP-01')?.pnl.kept).toBeLessThan(0);
    expect(keptRate(product('KIT-09')?.pnl ?? result.current.pnl)).toBeGreaterThan(0.4);
    expect(Math.round(product('COF-02')?.stock?.coverDays ?? 0)).toBe(6);
    expect(result.decisions.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['fixLoss', 'reorder', 'dropDiscount', 'pushProduct']));
    const effect = (code: string) => result.discounts.find((discount) => discount.code === code);
    expect(effect('OCT20')?.brought).toBeLessThan(effect('OCT20')?.given ?? 0);
    expect(effect('WHITE15')?.brought).toBeGreaterThan(effect('WHITE15')?.given ?? 0);
  });

  it('offers a template that can be read back', async () => {
    const { summary, dataset } = await load(templateCsv('ar', 'SAR'));
    expect(summary.used + summary.cancelled).toBe(summary.rows);
    expect(dataset).not.toBeNull();
  });
});
