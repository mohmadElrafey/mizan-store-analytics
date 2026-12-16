export interface Random {
  next(): number;
  chance(probability: number): boolean;
  poisson(mean: number): number;
  pick<T>(items: readonly T[], weight: (item: T) => number): T;
}

/** Seeded generator (mulberry32): the demo must show the same store on every visit. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  return {
    next,
    chance: (probability) => next() < probability,
    poisson(mean) {
      const limit = Math.exp(-mean);
      let count = 0;
      for (let product = next(); product > limit; product *= next()) count++;
      return count;
    },
    pick(items, weight) {
      let target = next() * items.reduce((sum, item) => sum + weight(item), 0);
      for (const item of items) {
        target -= weight(item);
        if (target < 0) return item;
      }
      const last = items.at(-1);
      if (last === undefined) throw new Error('pick() needs at least one item');
      return last;
    },
  };
}
