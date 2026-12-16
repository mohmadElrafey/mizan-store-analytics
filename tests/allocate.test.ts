import { describe, expect, it } from 'vitest';
import { allocate, scaleToTotal } from '../src/domain/allocate';
import { createRandom } from '../src/sample/random';

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

describe('allocate', () => {
  it('splits by weight', () => {
    expect(allocate(1000, [1, 3])).toEqual([250, 750]);
  });

  it('never loses a piastre when the split is uneven', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([33, 34, 33]);
    expect(sum(allocate(1, [5, 5, 5, 5]))).toBe(1);
  });

  it('shares equally when there is nothing to weigh by', () => {
    expect(allocate(10, [0, 0])).toEqual([5, 5]);
  });

  it('gives nothing to a zero weight beside a real one', () => {
    expect(allocate(999, [0, 7, 0])).toEqual([0, 999, 0]);
  });

  it('returns whole, non-negative shares that add up, for any input', () => {
    const random = createRandom(7);
    for (let round = 0; round < 500; round++) {
      const total = Math.floor(random.next() * 1e9);
      const weights = Array.from({ length: 1 + Math.floor(random.next() * 40) }, () => random.next() * 1e7);
      const shares = allocate(total, weights);
      expect(sum(shares)).toBe(total);
      expect(shares.every((share) => Number.isInteger(share) && share >= 0)).toBe(true);
    }
  });
});

describe('scaleToTotal', () => {
  it('sums to the target exactly', () => {
    expect(sum(scaleToTotal([1, 1, 1], 10_000))).toBe(10_000);
    expect(scaleToTotal([1, 1, 1], 10_000)).toEqual([3334, 3333, 3333]);
  });

  it('handles a loss, where one value is negative', () => {
    const scaled = scaleToTotal([80, 35, -15], 10_000);
    expect(scaled).toEqual([8000, 3500, -1500]);
    expect(sum(scaleToTotal([83, 37, -17], 10_000))).toBe(10_000);
  });

  it('returns zeros instead of dividing by zero', () => {
    expect(scaleToTotal([0, 0], 100)).toEqual([0, 0]);
  });
});
