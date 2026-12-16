import type { Analysis } from '../../domain/analysis';
import { salesOf } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import { Section } from '../shell/Section';
import { CHART_LIMIT, ProductScatter } from './ProductScatter';
import { ProductTable } from './ProductTable';
import styles from './Products.module.css';

export function Products({ analysis, onOpenProduct }: { analysis: Analysis; onOpenProduct: (key: string) => void }) {
  const { t, fmt } = useI18n();
  const { products, current } = analysis;
  const losers = products.filter((product) => product.pnl.kept < 0).length;
  const bestSeller = products.reduce<(typeof products)[number] | null>(
    (best, product) => (best && salesOf(best.pnl) >= salesOf(product.pnl) ? best : product),
    null,
  );
  const title = t.products.title(losers, fmt.number(losers), fmt.number(products.length), (bestSeller?.pnl.kept ?? 0) < 0);

  return (
    <Section id="products" title={title} intro={t.products.chartLabel}>
      <div className={styles.axisNames}>
        <span>{t.products.yAxis}</span>
        <ul className={styles.legend}>
          <li className={styles.makes}>{t.products.makes}</li>
          <li className={styles.loses}>{t.products.loses}</li>
        </ul>
      </div>
      <ProductScatter products={products} total={current.pnl} onOpen={onOpenProduct} />
      <p className={styles.xName}>{t.products.xAxis}</p>
      {products.length > CHART_LIMIT && <p className="quiet small">{t.products.chartLimited(fmt.number(CHART_LIMIT), fmt.number(products.length))}</p>}
      <ProductTable products={products} hasStock={analysis.hasStock} onOpen={onOpenProduct} />
    </Section>
  );
}
