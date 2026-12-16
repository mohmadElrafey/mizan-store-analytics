/** Time runs in reading direction: the first bucket sits at the start edge. */
export interface TimeAxis {
  /** Centre of a bucket. */
  x: (index: number) => number;
  step: number;
  bar: number;
  /** Buckets that get a date label without crowding. */
  labelled: (index: number) => boolean;
}

export function timeAxis(count: number, inner: { start: number; end: number; width: number }, rtl: boolean): TimeAxis {
  const step = (inner.width - inner.start - inner.end) / Math.max(1, count);
  const every = Math.max(1, Math.ceil(58 / step));
  return {
    x: (index) => {
      const fromStart = inner.start + step * (index + 0.5);
      return rtl ? inner.width - fromStart : fromStart;
    },
    step,
    bar: Math.max(2, Math.min(24, step - 4)),
    labelled: (index) => (count - 1 - index) % every === 0,
  };
}

/** A bar from zero with its data end softly rounded and its foot square on the line. */
export function barPath(x: number, width: number, zero: number, value: number): string {
  const height = Math.abs(value - zero);
  if (height < 0.5) return '';
  const r = Math.min(3, width / 2, height);
  const up = value < zero ? -1 : 1;
  const left = x - width / 2;
  return `M${left} ${zero}V${value - up * r}q0 ${up * r} ${r} ${up * r}h${width - 2 * r}q${r} 0 ${r} ${-up * r}V${zero}Z`;
}
