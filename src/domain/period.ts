import { type DayRange, monthOf, monthRange, rangeLength } from './calendar';

export const PERIODS = ['4w', '13w', '26w', 'all'] as const;
export type PeriodId = (typeof PERIODS)[number];
const DAYS: Record<Exclude<PeriodId, 'all'>, number> = { '4w': 28, '13w': 91, '26w': 182 };

export interface Period {
  id: PeriodId;
  range: DayRange;
  /** The same number of days just before, or null when the file does not reach back that far. */
  previous: DayRange | null;
}

export const periodAvailable = (id: PeriodId, file: DayRange): boolean =>
  id === 'all' || rangeLength(file) > DAYS[id];

/** Periods are counted back from the last order in the file, not from today. */
export function resolvePeriod(requested: PeriodId, file: DayRange): Period {
  const id = periodAvailable(requested, file) ? requested : 'all';
  if (id === 'all') return { id, range: file, previous: null };
  const days = DAYS[id];
  const range = { from: file.to - days + 1, to: file.to };
  const previous = { from: range.from - days, to: range.from - 1 };
  return { id, range, previous: previous.from >= file.from ? previous : null };
}

export type BucketUnit = 'day' | 'week' | 'month';

export interface Bucket extends DayRange {
  /** A calendar month only partly covered by the range. */
  partial: boolean;
}

export function bucketUnit(range: DayRange): BucketUnit {
  const days = rangeLength(range);
  if (days <= 35) return 'day';
  return days <= 190 ? 'week' : 'month';
}

/** Weeks are counted back from the end so the latest bar is always a full week. */
export function bucketsFor(range: DayRange, unit: BucketUnit): Bucket[] {
  const buckets: Bucket[] = [];
  if (unit === 'month') {
    for (let month = monthOf(range.from); month <= monthOf(range.to); month++) {
      const whole = monthRange(month);
      const from = Math.max(whole.from, range.from);
      const to = Math.min(whole.to, range.to);
      buckets.push({ from, to, partial: from !== whole.from || to !== whole.to });
    }
    return buckets;
  }
  const size = unit === 'day' ? 1 : 7;
  for (let to = range.to; to >= range.from; to -= size) {
    const from = Math.max(range.from, to - size + 1);
    buckets.unshift({ from, to, partial: to - from + 1 < size });
  }
  return buckets;
}
