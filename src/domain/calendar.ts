/** Dates are whole days since 1970-01-01 (UTC). Orders have no reliable time zone, so none is implied. */
const MS_PER_DAY = 86_400_000;
export const DAYS_PER_MONTH = 365.25 / 12;

export interface DayRange {
  from: number;
  to: number;
}

export function dayFromYmd(year: number, month: number, date: number): number | null {
  const ms = Date.UTC(year, month - 1, date);
  const check = new Date(ms);
  const exists = check.getUTCMonth() === month - 1 && check.getUTCDate() === date;
  return exists ? ms / MS_PER_DAY : null;
}

/** "2026-11-30" to a day, or null when there is no such date. */
export function dayFromIso(text: string): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return parts && dayFromYmd(Number(parts[1]), Number(parts[2]), Number(parts[3]));
}

export const dayToDate = (day: number): Date => new Date(day * MS_PER_DAY);

export function dayToIso(day: number): string {
  return dayToDate(day).toISOString().slice(0, 10);
}

/** Months counted from year 0, so consecutive months differ by one. */
export function monthOf(day: number): number {
  const date = dayToDate(day);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function monthRange(month: number): DayRange {
  const year = Math.floor(month / 12);
  const index = month % 12;
  return { from: Date.UTC(year, index, 1) / MS_PER_DAY, to: Date.UTC(year, index + 1, 1) / MS_PER_DAY - 1 };
}

export const rangeLength = (range: DayRange): number => range.to - range.from + 1;
export const inRange = (day: number, range: DayRange): boolean => day >= range.from && day <= range.to;
