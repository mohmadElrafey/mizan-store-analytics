import type { Analysis } from '../../domain/analysis';
import { useI18n } from '../../i18n/I18n';
import { BarList } from '../../ui/BarList';
import { Section } from '../shell/Section';

const SHOWN = 8;

export function Stock({ analysis, restockDays, onOpenProduct }: { analysis: Analysis; restockDays: number; onOpenProduct: (key: string) => void }) {
  const { t, fmt } = useI18n();
  const levels = analysis.products
    .flatMap(({ key, name, stock }) => (stock && stock.coverDays !== null ? [{ key, name, left: stock.stock, days: stock.coverDays }] : []))
    .sort((a, b) => a.days - b.days);
  if (!analysis.hasStock || levels.length === 0) return <Section id="stock" title={t.nav.stock} intro={t.stock.none}>{null}</Section>;

  const atRisk = levels.filter(({ days }) => days < restockDays).length;
  const shown = levels.slice(0, Math.max(SHOWN, Math.min(atRisk, 20)));
  const scale = Math.max(restockDays * 1.5, shown.at(-1)?.days ?? 0);
  const title = atRisk === 0 ? t.stock.titleFine : t.stock.titleRisk(atRisk, fmt.number(atRisk));

  return (
    <Section id="stock" title={title} intro={t.stock.intro}>
      <BarList
        reference={{ share: restockDays / scale, label: t.stock.restock(restockDays, fmt.number(restockDays)) }}
        onOpen={onOpenProduct}
        items={shown.map(({ key, name, left, days }) => ({
          key,
          label: name,
          share: days / scale,
          tone: days < restockDays ? 'lost' : 'cost',
          value: t.stock.days(Math.floor(days), fmt.number(Math.floor(days))),
          note: t.stock.left(fmt.number(left)),
        }))}
      />
    </Section>
  );
}
