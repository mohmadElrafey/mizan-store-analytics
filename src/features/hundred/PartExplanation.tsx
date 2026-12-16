import type { Analysis } from '../../domain/analysis';
import { useI18n } from '../../i18n/I18n';
import type { Pick } from './HundredFigure';
import styles from './PartExplanation.module.css';

/** Every number can show its working: the rule, where the figure came from, and who causes most of it. */
export function PartExplanation({ part, analysis, onOpenProduct }: { part: Pick; analysis: Analysis; onOpenProduct: (key: string) => void }) {
  const { t, fmt } = useI18n();
  const { pnl } = analysis.current;
  const amount = part === 'kept' ? pnl.kept : pnl.parts[part];
  const assumed = part === 'kept' ? 0 : pnl.assumed[part];
  const basis =
    assumed === 0 ? t.explain.allFile : assumed === amount ? t.explain.allAssumed : t.explain.mixed(fmt.percent(assumed / amount));
  const top =
    part === 'kept'
      ? []
      : analysis.products
          .filter((product) => product.pnl.parts[part] > 0)
          .sort((a, b) => b.pnl.parts[part] - a.pnl.parts[part])
          .slice(0, 3);

  return (
    <div className={styles.panel} aria-live="polite">
      <div className={styles.lead}>
        <h2 className={styles.name}>{part === 'kept' && amount < 0 ? t.parts.lost : t.parts[part]}</h2>
        <p className="figures">{amount === 0 ? t.explain.none : fmt.money(Math.abs(amount))}</p>
      </div>
      <div>
        <h3 className={styles.heading}>{t.explain.how}</h3>
        <p>{t.explain.formulas[part]}</p>
      </div>
      {part === 'kept' ? (
        <div>
          <h3 className={styles.heading}>{t.explain.basis}</h3>
          <ul className={styles.key}>
            <li>
              <span className={styles.solid} /> {t.answer.solid}
            </li>
            <li>
              <span className={styles.hatched} /> {t.answer.hatched}
            </li>
          </ul>
          <p className="quiet small">{t.answer.pickHint}</p>
        </div>
      ) : (
        amount > 0 && (
          <div>
            <h3 className={styles.heading}>{t.explain.basis}</h3>
            <p>{basis}</p>
            <h3 className={`${styles.heading} ${styles.second}`}>{t.explain.top}</h3>
            <ul>
              {top.map((product) => (
                <li key={product.key} className={styles.product}>
                  <button type="button" className="link" onClick={() => onOpenProduct(product.key)}>
                    <bdi>{product.name}</bdi>
                  </button>
                  <span className="figures">{fmt.money(product.pnl.parts[part])}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}
