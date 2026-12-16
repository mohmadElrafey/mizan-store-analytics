/**
 * Splitting money without losing a piastre. Every amount is an integer in minor units, and every split
 * returns integers that add up to exactly the amount that went in.
 */

/**
 * Splits `total` over `count` weights in a single pass. Each share is the difference between two rounded
 * running totals, so the shares always sum to `total` and no share is off by more than one minor unit.
 * Falls back to equal shares when every weight is zero.
 */
export function allocateInto(
  total: number,
  count: number,
  weightAt: (index: number) => number,
  assign: (index: number, share: number) => void,
): void {
  let weightSum = 0;
  for (let i = 0; i < count; i++) weightSum += weightAt(i);
  const equal = weightSum <= 0;
  const divisor = equal ? count : weightSum;

  let running = 0;
  let assigned = 0;
  for (let i = 0; i < count; i++) {
    running += equal ? 1 : weightAt(i);
    const upTo = Math.round(total * (running / divisor));
    assign(i, upTo - assigned);
    assigned = upTo;
  }
}

export function allocate(total: number, weights: readonly number[]): number[] {
  const shares = new Array<number>(weights.length).fill(0);
  allocateInto(
    total,
    weights.length,
    (i) => weights[i] ?? 0,
    (i, share) => {
      shares[i] = share;
    },
  );
  return shares;
}

/**
 * Rescales values so that they sum to exactly `target`, giving the leftover units to the largest
 * remainders. Values may be negative as long as their sum is positive (a loss is a negative remainder).
 */
export function scaleToTotal(values: readonly number[], target: number): number[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return values.map(() => 0);

  const exact = values.map((value) => (value * target) / sum);
  const scaled = exact.map(Math.floor);
  let missing = target - scaled.reduce((a, b) => a + b, 0);

  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (missing <= 0) break;
    scaled[index] = (scaled[index] ?? 0) + 1;
    missing--;
  }
  return scaled;
}
