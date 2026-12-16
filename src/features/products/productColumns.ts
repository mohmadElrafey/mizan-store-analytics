import { type ProductResult, returnRate } from '../../domain/analysis';
import { keptRate, salesOf } from '../../domain/pnl';

export type ColumnId = 'name' | 'units' | 'sales' | 'kept' | 'rate' | 'returns' | 'cover';

export const COLUMN_VALUES: Record<Exclude<ColumnId, 'name'>, (product: ProductResult) => number> = {
  units: ({ units }) => units,
  sales: ({ pnl }) => salesOf(pnl),
  kept: ({ pnl }) => pnl.kept,
  rate: ({ pnl }) => keptRate(pnl),
  returns: returnRate,
  // No stock figure, or nothing sold lately, sorts as "lasts for ever".
  cover: ({ stock }) => stock?.coverDays ?? Infinity,
};

export interface Sort {
  column: ColumnId;
  descending: boolean;
}

export function sortProducts(products: readonly ProductResult[], { column, descending }: Sort, locale: string): ProductResult[] {
  const direction = descending ? -1 : 1;
  if (column === 'name') return [...products].sort((a, b) => direction * a.name.localeCompare(b.name, locale));
  const value = COLUMN_VALUES[column];
  // Comparing instead of subtracting: Infinity - Infinity is NaN.
  return [...products].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return x === y ? 0 : direction * (x < y ? -1 : 1);
  });
}
