export type Currency = 'EGP' | 'SAR' | 'AED';
export const CURRENCIES: readonly Currency[] = ['EGP', 'SAR', 'AED'];

export interface Assumptions {
  /** Share of the list price, used for products whose cost is not in the file. */
  productCostPercent: number;
  /** Minor units per order. */
  shippingPerOrder: number;
  feePercent: number;
  /** Minor units per returned order: the trip back, inspection, repacking. */
  returnHandling: number;
  /** Share of returned goods that can be sold again. The rest is written off. */
  resellablePercent: number;
  /** Minor units per calendar month. */
  adsPerMonth: number;
  /** Days between ordering stock and having it on the shelf. */
  restockDays: number;
  /** Ignore the figures in the file and use the assumption instead. */
  overrideCost: boolean;
  overrideShipping: boolean;
  overrideFee: boolean;
}

/** One Saudi riyal or UAE dirham is taken as ten Egyptian pounds when scaling the demo amounts. */
export const DEMO_SCALE: Record<Currency, number> = { EGP: 1, SAR: 0.1, AED: 0.1 };

/** The figures the panel starts from, with amounts in whole Egyptian pounds. */
export interface StartingFigures {
  productCostPercent: number;
  shippingPerOrder: number;
  feePercent: number;
  returnHandling: number;
  resellablePercent: number;
  adsPerMonth: number;
  restockDays: number;
}

export const DEFAULT_FIGURES: StartingFigures = {
  productCostPercent: 50,
  shippingPerOrder: 75,
  feePercent: 2.75,
  returnHandling: 80,
  resellablePercent: 85,
  adsPerMonth: 39_000,
  restockDays: 14,
};

export function sampleAssumptions(currency: Currency, figures: StartingFigures = DEFAULT_FIGURES): Assumptions {
  const minor = (pounds: number): number => Math.round(pounds * DEMO_SCALE[currency] * 100);
  return {
    ...figures,
    shippingPerOrder: minor(figures.shippingPerOrder),
    returnHandling: minor(figures.returnHandling),
    adsPerMonth: minor(figures.adsPerMonth),
    overrideCost: false,
    overrideShipping: false,
    overrideFee: false,
  };
}

/** For an imported file ads start at zero: inventing a spend the owner never mentioned would be a lie. */
export function importAssumptions(currency: Currency): Assumptions {
  return { ...sampleAssumptions(currency), adsPerMonth: 0 };
}

const keysOf = (assumptions: Assumptions): (keyof Assumptions)[] => Object.keys(assumptions) as (keyof Assumptions)[];

export const sameAssumptions = (a: Assumptions, b: Assumptions): boolean => keysOf(a).every((key) => a[key] === b[key]);

/** Moves the panel to new starting figures, except for those the visitor has set. */
export function carryAssumptions(current: Assumptions, before: Assumptions, after: Assumptions): Assumptions {
  const moved = keysOf(current).filter((key) => current[key] !== before[key]);
  return { ...after, ...Object.fromEntries(moved.map((key) => [key, current[key]])) };
}

export const LIMITS = {
  productCostPercent: { min: 0, max: 100, step: 1 },
  shippingPerOrder: { min: 0, max: 30_000, step: 100 },
  feePercent: { min: 0, max: 15, step: 0.25 },
  returnHandling: { min: 0, max: 30_000, step: 100 },
  resellablePercent: { min: 0, max: 100, step: 5 },
  adsPerMonth: { min: 0, max: 10_000_000, step: 50_000 },
  restockDays: { min: 1, max: 90, step: 1 },
} as const;

export type NumericAssumption = keyof typeof LIMITS;

/** Values reach the engine from inputs and from storage; neither is trusted to be a sane number. */
export function sanitizeAssumptions(input: Assumptions): Assumptions {
  const clean = { ...input };
  for (const key of Object.keys(LIMITS) as NumericAssumption[]) {
    const value = Number(input[key]);
    const ceiling = key.endsWith('Percent') ? LIMITS[key].max : 1e12;
    clean[key] = Number.isFinite(value) ? Math.min(ceiling, Math.max(LIMITS[key].min, value)) : 0;
  }
  return clean;
}
