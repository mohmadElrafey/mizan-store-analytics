import { describe, expect, it } from 'vitest';
import { dayToIso } from '../src/domain/calendar';
import { type DecimalMark, detectDecimalMark, parseMoney, parseQuantity } from '../src/ingest/numbers';
import { type DateOrder, detectDateOrder, parseDate } from '../src/ingest/dates';
import { CsvParser, type Delimiter, detectDelimiter, UnclosedQuoteError } from '../src/ingest/csvParser';
import { detectEncoding } from '../src/ingest/encoding';
import { detectMapping, missingFields } from '../src/ingest/columns';
import { readStatus } from '../src/ingest/statuses';

function parse(text: string, delimiter: Delimiter = ',', chunkSize = Infinity): string[][] {
  const rows: string[][] = [];
  const parser = new CsvParser(delimiter, (fields) => rows.push(fields));
  for (let i = 0; i < text.length; i += chunkSize) parser.push(text.slice(i, i + chunkSize));
  parser.end();
  return rows;
}

describe('CsvParser', () => {
  const tricky = 'a,"b ""quoted"", with comma",c\r\n"line\r\nbreak",,"" \n\n,x,"""" \rlast,"é,ع",5" tall';

  it('reads quotes, commas, line breaks and stray quotes', () => {
    expect(parse(tricky)).toEqual([
      ['a', 'b "quoted", with comma', 'c'],
      ['line\r\nbreak', '', ' '],
      ['', 'x', '" '],
      ['last', 'é,ع', '5" tall'],
    ]);
  });

  it('gives the same rows wherever the text is cut', () => {
    const whole = parse(tricky);
    for (let size = 1; size <= 12; size++) expect(parse(tricky, ',', size)).toEqual(whole);
  });

  it('reports the row number in the file, counting blank lines', () => {
    const rows: number[] = [];
    const parser = new CsvParser(',', (_, row) => rows.push(row));
    parser.push('h\n\n\nx\ny');
    parser.end();
    expect(rows).toEqual([1, 4, 5]);
  });

  it('stops on a quote that never closes instead of swallowing the file', () => {
    expect(() => parse(`a,b\nc,"d\n${'x,y\n'.repeat(100)}`)).toThrow(UnclosedQuoteError);
    expect(() => parse(`a\n"${'x'.repeat(200_000)}`, ',', 1000)).toThrow(UnclosedQuoteError);
  });
});

describe('detectDelimiter', () => {
  it.each([
    ['id,price\n1,2\n3,4', ','],
    ['id;price;note\n1;12,50;a\n2;13,75;b', ';'],
    ['id\tprice\n1\t1,000', '\t'],
    ['id|price\n1|2', '|'],
    ['sep=;\nid;price\n1;2', ';'],
    ['only one column\nvalue', ','],
  ])('%j', (text, expected) => {
    expect(detectDelimiter(text)).toBe(expected);
  });
});

describe('detectEncoding', () => {
  it('tells UTF-8 from Windows-1256 and UTF-16', () => {
    const utf8 = new TextEncoder().encode('المنتج,السعر');
    expect(detectEncoding(utf8, true)).toBe('utf-8');
    // "المنتج" in Windows-1256.
    expect(detectEncoding(Uint8Array.of(0xc7, 0xe1, 0xe3, 0xe4, 0xca, 0xcc), true)).toBe('windows-1256');
    expect(detectEncoding(Uint8Array.of(0xff, 0xfe, 0x27, 0x06), true)).toBe('utf-16le');
  });

  it('forgives a sample cut in the middle of a letter, but not a broken file', () => {
    const cut = new TextEncoder().encode('سعر').slice(0, 5);
    expect(detectEncoding(cut, false)).toBe('utf-8');
    expect(detectEncoding(cut, true)).toBe('windows-1256');
  });
});

describe('parseMoney', () => {
  it.each<[string, number | null]>([
    ['1234', 123_400],
    ['1,234.50', 123_450],
    ['EGP 1,234.5', 123_450],
    ['١٬٢٣٤٫٥٠ ج.م.', 123_450],
    ['٤٥٠ جنيه', 45_000],
    ['۲۵ ر.س', 2500],
    ['د.إ.\u200f 75.25', 7525],
    ['\u200e$19.99', 1999],
    ['(120.00)', -12_000],
    ['-5', -500],
    ['1 250', 125_000],
    ['1.005', 101],
    ['.5', 50],
    ['0', 0],
    ['', null],
    ['free', null],
    ['12abc', null],
    ['1.2.3', null],
    ['1e5', null],
    ['Infinity', null],
    ['99999999999999999999', null],
  ])('%j', (text, expected) => {
    expect(parseMoney(text)).toBe(expected);
  });

  it('reads European marks once the column is known to use them', () => {
    expect(parseMoney('1.234,50', ',')).toBe(123_450);
    expect(parseMoney('12,5', ',')).toBe(1250);
    expect(parseQuantity('1,5', ',')).toBe(1.5);
  });

  it.each<[string[], DecimalMark]>([
    [['1.234,50', '20'], ','],
    [['12,50', '1,00'], ','],
    [['1,234.50', '12'], '.'],
    [['1,234', '2,500'], '.'],
    [[], '.'],
  ])('detects the decimal mark of %j', (samples, expected) => {
    expect(detectDecimalMark(samples)).toBe(expected);
  });

  // The worker does one thing at a time: a cell that takes minutes cannot be cancelled.
  it.each([
    ['digits', `${'1'.repeat(90_000)}x`],
    ['dots', `1${'.'.repeat(90_000)}1`],
  ])('gives up on a hostile cell of %s at once', (_, text) => {
    const started = performance.now();
    expect(parseMoney(text)).toBeNull();
    expect(detectDecimalMark([text])).toBe('.');
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('parseDate', () => {
  it.each<[string, DateOrder, string | null]>([
    ['2026-03-05', 'dmy', '2026-03-05'],
    ['2026-03-05 23:59:10 +0200', 'dmy', '2026-03-05'],
    ['2026-03-05T10:00:00Z', 'mdy', '2026-03-05'],
    ['05/03/2026', 'dmy', '2026-03-05'],
    ['05/03/2026 14:20', 'mdy', '2026-05-03'],
    ['5-3-26', 'dmy', '2026-03-05'],
    ['٠٥/٠٣/٢٠٢٦', 'dmy', '2026-03-05'],
    ['5 مارس 2026', 'dmy', '2026-03-05'],
    ['٥ أغسطس ٢٠٢٦', 'dmy', '2026-08-05'],
    ['Mar 5, 2026', 'dmy', '2026-03-05'],
    ['Thursday, 5 March 2026', 'dmy', '2026-03-05'],
    ['46086', 'dmy', '2026-03-05'],
    ['31/02/2026', 'dmy', null],
    ['13/25/2026', 'dmy', null],
    ['2026-13-01', 'dmy', null],
    ['1899-01-01', 'dmy', null],
    ['yesterday', 'dmy', null],
    ['', 'dmy', null],
  ])('%j as %s', (text, order, expected) => {
    const result = parseDate(text, order);
    expect(result === null ? null : dayToIso(result)).toBe(expected);
  });

  it('settles day or month first from the whole column, and says when it cannot', () => {
    expect(detectDateOrder(['03/04/2026', '25/04/2026'])).toEqual({ order: 'dmy', ambiguous: false });
    expect(detectDateOrder(['03/04/2026', '04/25/2026'])).toEqual({ order: 'mdy', ambiguous: false });
    expect(detectDateOrder(['03/04/2026', '05/06/2026'])).toEqual({ order: 'dmy', ambiguous: true });
    expect(detectDateOrder(['2026-04-03'])).toEqual({ order: 'dmy', ambiguous: false });
  });
});

describe('detectMapping', () => {
  const fields = (headers: string[], row: string[]) =>
    Object.fromEntries(Object.entries(detectMapping(headers, [row])).map(([field, column]) => [field, headers[column]]));

  it('reads a Shopify-style export', () => {
    const headers = ['Name', 'Email', 'Financial Status', 'Paid at', 'Subtotal', 'Shipping', 'Total', 'Discount Code', 'Discount Amount', 'Shipping Method', 'Created at', 'Lineitem quantity', 'Lineitem name', 'Lineitem price', 'Lineitem sku', 'Billing Name', 'Refunded Amount'];
    const row = ['#1001', 'a@b.c', 'paid', '2026-01-02', '100', '20', '120', 'X', '5', 'Standard', '2026-01-02', '1', 'Mug', '100', 'M1', 'Someone', '0'];
    expect(fields(headers, row)).toEqual({
      orderId: 'Name', status: 'Financial Status', date: 'Created at', shippingCharged: 'Shipping', discountCode: 'Discount Code',
      orderDiscount: 'Discount Amount', quantity: 'Lineitem quantity', product: 'Lineitem name', unitPrice: 'Lineitem price',
      sku: 'Lineitem sku', refund: 'Refunded Amount',
    });
  });

  it('reads Arabic platform headers, whatever the spelling of alef and ta marbuta', () => {
    const headers = ['رقم الطلب', 'حالة الطلب', 'تاريخ الطلب', 'إسم المنتج', 'رمز المنتج (SKU)', 'الكميّة', 'سعر المنتج', 'تكلفة الشحن', 'سعر التكلفة', 'المخزون'];
    const row = ['1', 'تم التوصيل', '2026-01-02', 'مج', 'M1', '٢', '١٠٠ ج.م', '50', '40', '9'];
    expect(fields(headers, row)).toEqual({
      orderId: 'رقم الطلب', status: 'حالة الطلب', date: 'تاريخ الطلب', product: 'إسم المنتج', sku: 'رمز المنتج (SKU)',
      quantity: 'الكميّة', unitPrice: 'سعر المنتج', shippingCost: 'تكلفة الشحن', unitCost: 'سعر التكلفة', stock: 'المخزون',
    });
  });

  it('does not trust a header whose values are something else', () => {
    expect(fields(['Date', 'Product', 'Price'], ['soon', 'Mug', 'ask us'])).toEqual({ product: 'Product' });
  });

  it('names what is missing', () => {
    expect(missingFields({ sku: 1, lineTotal: 2 })).toEqual(['date']);
    expect(missingFields({})).toEqual(['date', 'product', 'price']);
  });
});

describe('readStatus', () => {
  it.each([
    ['Delivered', 'sold'],
    ['partially_refunded', 'sold'],
    ['refunded', 'returned'],
    ['تم الاسترجاع', 'returned'],
    ['تم التوصيل', 'sold'],
    ['مُلغى', 'cancelled'],
    ['Voided', 'cancelled'],
    ['', 'sold'],
    ['؟؟ xyz', 'unknown'],
  ])('%s is %s', (text, expected) => {
    expect(readStatus(text)).toBe(expected);
  });
});
