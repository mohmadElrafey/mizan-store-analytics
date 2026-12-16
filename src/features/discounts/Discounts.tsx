import type { Analysis } from '../../domain/analysis';
import type { DiscountEffect } from '../../domain/discounts';
import { useI18n } from '../../i18n/I18n';
import { Section } from '../shell/Section';
import styles from './Discounts.module.css';

const SHOWN = 12;

export function Discounts({ analysis }: { analysis: Analysis }) {
  const { t } = useI18n();
  const effects = analysis.discounts.slice(0, SHOWN);
  if (effects.length === 0) return <Section id="discounts" title={t.nav.discounts} intro={t.discounts.none}>{null}</Section>;

  const judged = effects.flatMap((effect) => (effect.brought === null ? [] : [{ ...effect, net: effect.brought - effect.given }]));
  const worst = judged.reduce<(typeof judged)[number] | null>((a, b) => (a && a.net <= b.net ? a : b), null);
  const title = !worst ? t.discounts.titleUnknown : worst.net < 0 ? t.discounts.titleBad(worst.code) : t.discounts.titleGood;
  const scale = Math.max(1, ...effects.flatMap(({ given, brought }) => [given, brought ?? 0]));

  return (
    <Section id="discounts" title={title} intro={t.discounts.intro}>
      <ul>
        {effects.map((effect) => (
          <DiscountRow key={effect.code} effect={effect} scale={scale} />
        ))}
      </ul>
    </Section>
  );
}

function DiscountRow({ effect, scale }: { effect: DiscountEffect; scale: number }) {
  const { t, fmt } = useI18n();
  const { code, run, orders, given, brought, uplift } = effect;
  return (
    <li className={styles.row}>
      <div>
        <h3>
          <bdi>{code}</bdi>
        </h3>
        <p className="quiet small">{fmt.range(run)}</p>
        <p className="quiet small">
          {t.discounts.orders(orders, fmt.number(orders))}
          {uplift !== null && ` · ${t.discounts.uplift(Math.round(uplift * 100), fmt.percentChange(uplift))}`}
        </p>
      </div>
      <dl className={styles.bars}>
        <Bar label={t.discounts.given} amount={given} scale={scale} tone={styles.given} />
        {brought === null ? <p className="quiet small">{t.discounts.unjudged}</p> : <Bar label={t.discounts.brought} amount={brought} scale={scale} tone={styles.brought} />}
      </dl>
    </li>
  );
}

function Bar({ label, amount, scale, tone }: { label: string; amount: number; scale: number; tone: string | undefined }) {
  const { fmt } = useI18n();
  return (
    <div className={styles.bar}>
      <dt className="small">{label}</dt>
      <dd>
        <span className={`${styles.fill} ${tone}`} style={{ inlineSize: `${Math.max(0, amount / scale) * 70}%` }} />
        <strong className={`figures ${amount < 0 ? 'negative' : ''}`}>{fmt.money(amount)}</strong>
      </dd>
    </div>
  );
}
