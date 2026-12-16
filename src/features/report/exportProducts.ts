import type { Analysis } from '../../domain/analysis';
import { returnRate } from '../../domain/analysis';
import { toCsv } from '../../domain/csv';
import { COST_PARTS, keptRate, perHundred, salesOf } from '../../domain/pnl';
import type { Messages } from '../../i18n/en';
import { downloadText } from '../../ui/download';

/** One row per product and a total row, with plain numbers that a spreadsheet can add up itself. */
function productsCsv({ products, current }: Analysis, t: Messages): string {
  const units = (minor: number): number => minor / 100;
  const round = (value: number): number => Math.round(value * 100) / 100;
  const { columns } = t.products;
  return toCsv([
    ['SKU', columns.name, columns.units, columns.returns, columns.sales, ...COST_PARTS.map((part) => t.parts[part]), columns.kept, columns.rate],
    ...[...products]
      .sort((a, b) => b.pnl.kept - a.pnl.kept)
      .map((product) => [
        product.sku,
        product.name,
        product.units,
        round(returnRate(product)),
        units(salesOf(product.pnl)),
        ...COST_PARTS.map((part) => units(product.pnl.parts[part])),
        units(product.pnl.kept),
        round(keptRate(product.pnl) * 100),
      ]),
    ['', t.trend.sales, null, null, units(salesOf(current.pnl)), ...COST_PARTS.map((part) => units(current.pnl.parts[part])), units(current.pnl.kept), perHundred(current.pnl).kept / 100],
  ]);
}

export const exportProducts = (analysis: Analysis, t: Messages): void => downloadText('mizan-products.csv', productsCsv(analysis, t));
