import type { ProductResult } from '../../domain/analysis';
import { COST_PARTS, salesOf, splitTotal } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import detail from './ProductDetail.module.css';
import styles from './UnitBreakdown.module.css';

interface Step {
  id: string;
  label: string;
  amount: number;
  from: number;
  to: number;
  tone: 'total' | 'cost' | 'lost' | 'kept';
}

/** The price of one piece, worn down cost by cost until what is left remains. */
export function UnitBreakdown({ product }: { product: ProductResult }) {
  const { t, fmt } = useI18n();
  const price = Math.round(salesOf(product.pnl) / product.units);
  const { parts, kept } = splitTotal(product.pnl, price);

  let remaining = price;
  const steps: Step[] = [{ id: 'price', label: t.detail.perPiece, amount: price, from: 0, to: price, tone: 'total' }];
  for (const part of COST_PARTS) {
    if (parts[part] === 0) continue;
    steps.push({ id: part, label: t.parts[part], amount: -parts[part], from: remaining - parts[part], to: remaining, tone: part === 'returns' ? 'lost' : 'cost' });
    remaining -= parts[part];
  }
  steps.push({ id: 'kept', label: kept < 0 ? t.parts.lost : t.parts.kept, amount: kept, from: Math.min(0, kept), to: Math.max(0, kept), tone: kept < 0 ? 'lost' : 'kept' });

  const lowest = Math.min(0, ...steps.map(({ from }) => from));
  const span = price - lowest || 1;
  const percent = (value: number): string => `${(value / span) * 100}%`;

  return (
    <section className={detail.block}>
      <h3>{t.detail.unitTitle}</h3>
      <p className="quiet small">{product.pnl.delivery > 0 ? `${t.detail.unitNote} ${t.detail.perPiece} ${t.detail.delivery}.` : t.detail.unitNote}</p>
      <table className={styles.table}>
        <tbody>
          {steps.map(({ id, label, amount, from, to, tone }) => (
            <tr key={id} className={tone === 'total' || id === 'kept' ? styles.sum : undefined}>
              <th scope="row">{label}</th>
              <td className={styles.track} aria-hidden="true">
                <svg>
                  {lowest < 0 && <line x1={percent(-lowest)} x2={percent(-lowest)} y1="0" y2="100%" />}
                  <rect className={styles[tone]} x={percent(from - lowest)} y="5" width={percent(to - from)} height="14" />
                </svg>
              </td>
              <td className={`${styles.amount} figures ${amount < 0 && id === 'kept' ? 'negative' : ''}`}>{fmt.moneyExact(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
