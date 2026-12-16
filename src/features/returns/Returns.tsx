import { type Analysis, type ProductResult, returnRate } from '../../domain/analysis';
import { useI18n } from '../../i18n/I18n';
import { BarList } from '../../ui/BarList';
import { Section } from '../shell/Section';

const SHOWN = 8;

/** The fewest products that together cause at least half of what returns cost. */
function mainCauses(byCost: readonly ProductResult[], total: number): { count: number; share: number } {
  let sum = 0;
  let count = 0;
  for (const product of byCost) {
    if (sum >= total / 2) break;
    sum += product.pnl.parts.returns;
    count++;
  }
  return { count, share: sum / total };
}

export function Returns({ analysis, onOpenProduct }: { analysis: Analysis; onOpenProduct: (key: string) => void }) {
  const { t, fmt } = useI18n();
  const { products, current } = analysis;
  const total = current.pnl.parts.returns;
  if (total === 0) return <Section id="returns" title={t.returns.none}>{null}</Section>;

  const byCost = products.filter(({ returnedUnits }) => returnedUnits > 0).sort((a, b) => b.pnl.parts.returns - a.pnl.parts.returns);
  const { count, share } = mainCauses(byCost, total);
  const units = products.reduce((sum, product) => sum + product.units, 0);
  const average = products.reduce((sum, product) => sum + product.returnedUnits, 0) / units;
  const shown = byCost.slice(0, SHOWN);
  const scale = Math.max(...shown.map(returnRate), average) * 1.05;

  return (
    <Section id="returns" title={t.returns.title(count, fmt.percent(share))} intro={t.returns.intro}>
      <BarList
        reference={{ share: average / scale, label: t.returns.average(fmt.percent(average)) }}
        onOpen={onOpenProduct}
        items={shown.map((product) => ({
          key: product.key,
          label: product.name,
          share: returnRate(product) / scale,
          tone: returnRate(product) > average * 1.5 ? 'lost' : 'cost',
          value: fmt.percent(returnRate(product)),
          note: fmt.money(product.pnl.parts.returns),
        }))}
      />
    </Section>
  );
}
