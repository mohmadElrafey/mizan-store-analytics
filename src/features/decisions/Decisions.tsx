import type { Analysis } from '../../domain/analysis';
import type { Decision } from '../../domain/decisions';
import { type I18n, useI18n } from '../../i18n/I18n';
import { Section } from '../shell/Section';
import styles from './Decisions.module.css';

/** The wording of a decision, shared with the printed report. */
export function describeDecision(decision: Decision, nameOf: (key: string) => string, { t, fmt }: I18n) {
  const words = t.decisions;
  switch (decision.kind) {
    case 'fixLoss': {
      const { driver, driverShare, storeShare, currentPrice, breakEvenPrice, bestSeller } = decision;
      const remedy = breakEvenPrice === null ? words.stopSelling : words.raisePrice(fmt.money(currentPrice), fmt.money(breakEvenPrice));
      return {
        title: words.fixLoss(nameOf(decision.product), bestSeller),
        why: `${words.fixLossWhy[driver](fmt.percent(driverShare), fmt.percent(storeShare))} ${remedy}`,
        horizon: words.perMonth,
      };
    }
    case 'reorder': {
      const days = Math.floor(decision.coverDays);
      const empty = Math.max(1, Math.round(decision.emptyDays));
      return {
        title: words.reorder(nameOf(decision.product), days, fmt.number(days)),
        why: words.reorderWhy(fmt.number(decision.perDay, 1), empty, fmt.number(empty)),
        horizon: words.untilRestock,
      };
    }
    case 'dropDiscount':
      return {
        title: words.dropDiscount(decision.code),
        why: words.dropDiscountWhy(fmt.money(decision.given), fmt.money(decision.brought)),
        horizon: words.once,
      };
    case 'pushProduct': {
      const units = Math.round(decision.unitsPerMonth);
      return {
        title: words.pushProduct(nameOf(decision.product)),
        why: words.pushProductWhy(fmt.number(decision.keptPerHundred), units, fmt.number(units), fmt.money(decision.contributionPerUnit)),
        horizon: words.possible,
      };
    }
  }
}

export const isGain = ({ kind }: Decision): boolean => kind === 'pushProduct';
/** Money at stake with its direction: what you could gain, or what you are losing. */
export const signedStake = (decision: Decision): number => (isGain(decision) ? decision.stake : -decision.stake);

/** Looks names up once; a decision only carries the product's key. */
export function productNames(analysis: Analysis): (key: string) => string {
  const names = new Map(analysis.products.map(({ key, name }) => [key, name]));
  return (key) => names.get(key) ?? key;
}

export function Decisions({ analysis, onOpenProduct }: { analysis: Analysis; onOpenProduct: (key: string) => void }) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const nameOf = productNames(analysis);
  return (
    <Section id="decisions" close title={t.decisions.title} intro={t.decisions.intro}>
      {analysis.decisions.length === 0 ? (
        <p>{t.decisions.none}</p>
      ) : (
        <ol className={styles.list}>
          {analysis.decisions.map((decision) => {
            const { title, why, horizon } = describeDecision(decision, nameOf, i18n);
            return (
              <li key={`${decision.kind} ${decision.kind === 'dropDiscount' ? decision.code : decision.product}`} className={styles.item}>
                <div className={styles.text}>
                  <h3 className={styles.title}>{title}</h3>
                  <p className="quiet">{why}</p>
                </div>
                <p className={styles.stake}>
                  <span className={`${styles.amount} ${isGain(decision) ? styles.gain : styles.loss} figures`}>{fmt.moneyChange(signedStake(decision))}</span>
                  <span className="quiet small">{horizon}</span>
                </p>
                {decision.kind === 'dropDiscount' ? (
                  <a className={`${styles.more} link small`} href="#discounts">
                    {t.decisions.openDiscount}
                  </a>
                ) : (
                  <button type="button" className={`${styles.more} link small`} onClick={() => onOpenProduct(decision.product)}>
                    {t.decisions.open}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}
