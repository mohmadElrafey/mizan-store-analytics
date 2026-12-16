import { dayFromYmd } from '../domain/calendar';
import { foldText, toLatinDigits } from './text';

export type DateOrder = 'dmy' | 'mdy';

const MONTHS = new Map<string, number>(
  [
    ['jan', 'january', 'يناير', 'كانون الثاني'],
    ['feb', 'february', 'فبراير', 'شباط'],
    ['mar', 'march', 'مارس', 'اذار'],
    ['apr', 'april', 'ابريل', 'نيسان'],
    ['may', 'مايو', 'ايار'],
    ['jun', 'june', 'يونيو', 'يونيه', 'حزيران'],
    ['jul', 'july', 'يوليو', 'يوليه', 'تموز'],
    ['aug', 'august', 'اغسطس', 'اب'],
    ['sep', 'sept', 'september', 'سبتمبر', 'ايلول'],
    ['oct', 'october', 'اكتوبر', 'تشرين الاول'],
    ['nov', 'november', 'نوفمبر', 'تشرين الثاني'],
    ['dec', 'december', 'ديسمبر', 'كانون الاول'],
  ].flatMap((names, index) => names.map((name) => [name, index + 1] as const)),
);

const ISO = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/;
const NUMERIC = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/;
const DAY_NAME_YEAR = /^(\d{1,2}) ([\p{L} ]+?) (\d{4})(?!\d)/u;
const NAME_DAY_YEAR = /^(\p{L}+) (\d{1,2}) (\d{4})(?!\d)/u;
/** Excel stores dates as days since 1899-12-30; exports sometimes leak that number (2009 to 2064 here). */
const EXCEL_SERIAL = /^(\d{5})(?:\.\d+)?$/;
const EXCEL_EPOCH_OFFSET = 25_569;

const fullYear = (year: string): number => (year.length === 2 ? 2000 + Number(year) : Number(year));

function plausible(day: number | null): number | null {
  // 2000-01-01 to 2099-12-31: anything else is a typo or not a date.
  return day !== null && day >= 10_957 && day < 47_482 ? day : null;
}

export function parseDate(text: string, order: DateOrder): number | null {
  const value = toLatinDigits(text).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();

  const iso = ISO.exec(value);
  if (iso) return plausible(dayFromYmd(Number(iso[1]), Number(iso[2]), Number(iso[3])));

  const numeric = NUMERIC.exec(value);
  if (numeric) {
    const [, first = '', second = '', year = ''] = numeric;
    const [date, month] = order === 'dmy' ? [first, second] : [second, first];
    return plausible(dayFromYmd(fullYear(year), Number(month), Number(date)));
  }

  const serial = EXCEL_SERIAL.exec(value);
  if (serial) {
    const day = Number(serial[1]) - EXCEL_EPOCH_OFFSET;
    return day >= 14_245 && day < 34_700 ? day : null;
  }

  // Full weekday names in front ("Thursday, 5 March 2026") carry no information.
  const words = foldText(value).replace(/^(?:\p{L}+ )(?=\d{1,2} \p{L}+ \d{4})/u, '');
  const dayFirst = DAY_NAME_YEAR.exec(words);
  const nameFirst = dayFirst ? null : NAME_DAY_YEAR.exec(words);
  const month = MONTHS.get((dayFirst ? dayFirst[2] : nameFirst?.[1]) ?? '');
  const date = dayFirst ? dayFirst[1] : nameFirst?.[2];
  const year = dayFirst ? dayFirst[3] : nameFirst?.[3];
  return month ? plausible(dayFromYmd(Number(year), month, Number(date))) : null;
}

export interface DateOrderGuess {
  order: DateOrder;
  /** Every sampled date reads correctly both ways (like 03/04/2026), so the person has to confirm. */
  ambiguous: boolean;
}

export function detectDateOrder(samples: readonly string[]): DateOrderGuess {
  let dayFirst = 0;
  let monthFirst = 0;
  let numeric = 0;
  for (const sample of samples) {
    const match = NUMERIC.exec(toLatinDigits(sample).trim());
    if (!match) continue;
    numeric++;
    if (Number(match[1]) > 12) dayFirst++;
    if (Number(match[2]) > 12) monthFirst++;
  }
  if (dayFirst === 0 && monthFirst === 0) return { order: 'dmy', ambiguous: numeric > 0 };
  return { order: monthFirst > dayFirst ? 'mdy' : 'dmy', ambiguous: false };
}
