import type { Currency } from '../domain/assumptions';
import { type DayRange, dayToDate } from '../domain/calendar';
import { once } from '../domain/once';
import type { BucketUnit } from '../domain/period';
import type { Locale } from './locale';

/** Latin digits in both languages, as agreed for the whole product. */
export const TAGS: Record<Locale, string> = { en: 'en-GB', ar: 'ar-EG-u-nu-latn-ca-gregory' };

export interface Formatter {
  /** Whole currency units, the normal way to show an amount. */
  money: (minor: number) => string;
  /** With two decimals, for the price of a single piece. */
  moneyExact: (minor: number) => string;
  /** With an explicit plus or minus. */
  moneyChange: (minor: number) => string;
  /** Short axis label without the currency: 120K, 120 ألف. */
  compact: (minor: number) => string;
  /** Hundredths to "15.17". */
  hundredths: (value: number) => string;
  number: (value: number, decimals?: number) => string;
  /** Units left of each 100, always with one decimal so that a column lines up. */
  rate: (fraction: number) => string;
  /** A fraction to "12%" or "2.5%". */
  percent: (fraction: number, decimals?: number) => string;
  percentChange: (fraction: number) => string;
  date: (day: number) => string;
  range: (range: DayRange) => string;
  bucket: (range: DayRange, unit: BucketUnit) => string;
  bucketShort: (range: DayRange, unit: BucketUnit) => string;
  fileSize: (bytes: number) => string;
}

/**
 * Setting up a format costs far more than using it, and the first one of a language takes the browser tens of
 * milliseconds. So each is made when it is first needed, and kept.
 */
export function createFormatter(locale: Locale, currency: Currency): Formatter {
  const tag = TAGS[locale];
  const number = (options: Intl.NumberFormatOptions): Pick<Intl.NumberFormat, 'format'> => {
    const format = once(() => new Intl.NumberFormat(tag, options));
    // A real minus sign: the hyphen Intl writes in English is easy to miss in front of a currency.
    return { format: (value) => format().format(value).replace('-', '\u2212') };
  };
  const date = (options: Intl.DateTimeFormatOptions): (() => Intl.DateTimeFormat) =>
    once(() => new Intl.DateTimeFormat(tag, { timeZone: 'UTC', ...options }));

  const decimalsUpTo = cached((decimals: number) => number({ maximumFractionDigits: decimals }));
  const percentUpTo = cached((decimals: number) => number({ style: 'percent', maximumFractionDigits: decimals }));

  const whole = number({ style: 'currency', currency, maximumFractionDigits: 0 });
  const exact = number({ style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = number({ style: 'currency', currency, maximumFractionDigits: 0, signDisplay: 'exceptZero' });
  const compact = number({ notation: 'compact', maximumFractionDigits: 1 });
  const oneDecimal = number({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fixed = number({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signedPercent = number({ style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });
  const full = date({ day: 'numeric', month: 'short', year: 'numeric' });
  const dayMonth = date({ day: 'numeric', month: 'short' });
  const monthYear = date({ month: 'long', year: 'numeric' });
  const month = date({ month: 'short' });

  const span = (range: DayRange): string => full().formatRange(dayToDate(range.from), dayToDate(range.to));
  return {
    money: (minor) => whole.format(tidy(minor / 100)),
    moneyExact: (minor) => exact.format(minor / 100),
    moneyChange: (minor) => signed.format(tidy(minor / 100)),
    compact: (minor) => compact.format(minor / 100),
    hundredths: (value) => fixed.format(value / 100),
    number: (value, decimals = 0) => decimalsUpTo(decimals).format(value),
    rate: (fraction) => oneDecimal.format(fraction * 100),
    percent: (fraction, decimals = 0) => percentUpTo(decimals).format(fraction),
    percentChange: (fraction) => signedPercent.format(tidy(fraction * 100) / 100),
    date: (day) => full().format(dayToDate(day)),
    range: span,
    bucket: (range, unit) => (unit === 'month' ? monthYear().format(dayToDate(range.from)) : unit === 'day' ? full().format(dayToDate(range.from)) : span(range)),
    bucketShort: (range, unit) => (unit === 'month' ? month : dayMonth)().format(dayToDate(range.from)),
    fileSize: (bytes) => number({ style: 'unit', unit: bytes < 1e6 ? 'kilobyte' : 'megabyte', maximumFractionDigits: 1 }).format(bytes < 1e6 ? bytes / 1e3 : bytes / 1e6),
  };
}

function cached<Key, Value>(make: (key: Key) => Value): (key: Key) => Value {
  const made = new Map<Key, Value>();
  return (key) => {
    const value = made.get(key) ?? make(key);
    made.set(key, value);
    return value;
  };
}

/** Avoids "-0". */
const tidy = (value: number): number => Math.round(value) || 0;
