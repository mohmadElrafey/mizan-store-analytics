import { toLatinDigits } from './text';

export type DecimalMark = '.' | ',';

const PLAIN = /^\d{1,12}(\.\d{1,2})?$/;
const CURRENCY =
  /(?:egp|sar|aed|usd|eur|l\.?e\.?|s\.?r\.?|dhs?\.?|ج\s?\.?\s?م\.?|ر\s?\.?\s?س\.?|د\s?\.?\s?إ\.?|جنيه(?:ات)?|ريال(?:ات)?|درهم|دراهم|[$€£⃁﷼])/gi;
/** Written so that no digit can be matched in two ways: a long run of them would otherwise take minutes. */
const DIGITS = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
/** From the first digit to the last, without the marks around them. */
const FIRST_TO_LAST_DIGIT = /\d(?:.*\d)?/;
const INVISIBLE = /[\s\u00a0\u202f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

/** "1,234.50", "١٬٢٣٤٫٥٠ ج.م", "SAR 45", "(120.00)" to a canonical "1234.50" / "-120.00", or null. */
function canonical(text: string, mark: DecimalMark): string | null {
  let value = toLatinDigits(text).replace(INVISIBLE, '').replace(CURRENCY, '');
  const negative = /^\(.*\)$/.test(value) || /^[-−]|[-−]$/.test(value);
  value = value.replace(/[()−+-]/g, '');
  // The Arabic marks are unambiguous, whatever the column uses.
  value = value.replaceAll('٬', '');
  if (value.includes('٫')) value = value.replace(/[.,]/g, '').replace('٫', '.');
  else if (mark === ',') value = value.replaceAll('.', '').replace(',', '.');
  else value = value.replace(/[,'’]/g, '');
  if (!DIGITS.test(value)) return null;
  return negative ? `-${value}` : value;
}

/** Money as integer minor units, read digit by digit so that 1.005 or 19.99 never passes through a float. */
export function parseMoney(text: string, mark: DecimalMark = '.'): number | null {
  const value = PLAIN.test(text) && mark === '.' ? text : canonical(text, mark);
  if (value === null) return null;
  const negative = value.startsWith('-');
  const [whole = '', fraction = ''] = (negative ? value.slice(1) : value).split('.');
  const roundUp = Number(fraction[2] ?? 0) >= 5 ? 1 : 0;
  const minor = Number(whole || 0) * 100 + Number(fraction.slice(0, 2).padEnd(2, '0')) + roundUp;
  if (!Number.isSafeInteger(minor)) return null;
  return negative && minor !== 0 ? -minor : minor;
}

export function parseQuantity(text: string, mark: DecimalMark = '.'): number | null {
  const value = canonical(text, mark);
  return value === null ? null : Number(value);
}

/** One value alone is ambiguous ("1,234"); a column of them usually is not. */
export function detectDecimalMark(samples: readonly string[]): DecimalMark {
  let comma = 0;
  let dot = 0;
  for (const sample of samples) {
    const digits = FIRST_TO_LAST_DIGIT.exec(toLatinDigits(sample).replace(/[^\d.,]/g, ''))?.[0] ?? '';
    const lastComma = digits.lastIndexOf(',');
    const lastDot = digits.lastIndexOf('.');
    const both = lastComma >= 0 && lastDot >= 0;
    if (both ? lastComma > lastDot : /^\d+,\d{1,2}$/.test(digits)) comma++;
    else if (both || /^\d+\.\d{1,2}$/.test(digits)) dot++;
  }
  return comma > dot ? ',' : '.';
}
