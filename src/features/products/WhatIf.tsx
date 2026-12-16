import { useId, useState } from 'react';
import type { Pnl } from '../../domain/pnl';
import { breakEvenPriceChange, type Change, discountRateOf, NO_CHANGE, simulate, unitsToMatchToday } from '../../domain/whatif';
import { useI18n } from '../../i18n/I18n';
import detail from './ProductDetail.module.css';
import styles from './WhatIf.module.css';

export function WhatIf({ pnl, units, perMonth }: { pnl: Pnl; units: number; perMonth: number }) {
  const { t, fmt } = useI18n();
  const [change, setChange] = useState<Change>(NO_CHANGE);
  const currentDiscount = Math.round(discountRateOf(pnl) * 100);
  const touched = change.price !== 0 || change.shipping !== 0 || change.units !== 0 || change.discountRate !== null;

  const now = pnl.kept * perMonth;
  const then = simulate(pnl, change).kept * perMonth;
  const difference = then - now;

  return (
    <section className={detail.block}>
      <h3>{t.whatIf.title}</h3>
      <div className={styles.sliders}>
        <Slider label={t.whatIf.price} value={change.price} min={-0.3} max={0.5} text={fmt.percentChange(change.price)} onChange={(price) => setChange({ ...change, price })} />
        <Slider label={t.whatIf.shipping} value={change.shipping} min={-1} max={1} text={fmt.percentChange(change.shipping)} onChange={(shipping) => setChange({ ...change, shipping })} />
        <Slider
          label={t.whatIf.discount}
          value={change.discountRate ?? currentDiscount / 100}
          min={0}
          max={0.5}
          text={fmt.percent(change.discountRate ?? currentDiscount / 100)}
          onChange={(rate) => setChange({ ...change, discountRate: Math.round(rate * 100) === currentDiscount ? null : rate })}
        />
        <Slider label={t.whatIf.units} value={change.units} min={-0.8} max={1} text={fmt.percentChange(change.units)} onChange={(units) => setChange({ ...change, units })} />
      </div>
      <div className={styles.result} aria-live="polite">
        <p>
          <span className="quiet small">{t.whatIf.now}</span>
          <span className={`${styles.amount} figures ${now < 0 ? 'negative' : ''}`}>{fmt.money(now)}</span>
        </p>
        <p>
          <span className="quiet small">{t.whatIf.then}</span>
          <span className={`${styles.amount} figures ${then < 0 ? 'negative' : ''}`}>{fmt.money(then)}</span>
        </p>
        <p className={`${styles.difference} figures`}>{touched ? `${fmt.moneyChange(difference)} ${t.decisions.perMonth}` : t.whatIf.same}</p>
      </div>
      {pnl.kept < 0 ? <BreakEven pnl={pnl} change={change} units={units} /> : touched && <Verdict pnl={pnl} change={change} />}
      <p className="quiet small">{t.whatIf.assumption}</p>
      {touched && (
        <button type="button" className="link small" onClick={() => setChange(NO_CHANGE)}>
          {t.whatIf.reset}
        </button>
      )}
    </section>
  );
}

/** For a product that loses money, the useful number is the price that stops it under the other terms chosen. */
function BreakEven({ pnl, change, units }: { pnl: Pnl; change: Change; units: number }) {
  const { t, fmt } = useI18n();
  const terms = simulate(pnl, { ...change, price: 0, units: 0 });
  const increase = breakEvenPriceChange(terms);
  if (increase === null) return <p>{t.whatIf.never}</p>;
  return <p>{t.whatIf.breakEven(fmt.money((pnl.goods / units) * (1 + increase)))}</p>;
}

/** How wrong the "same number of sales" assumption may be before the change stops being worth it. */
function Verdict({ pnl, change }: { pnl: Pnl; change: Change }) {
  const { t, fmt } = useI18n();
  if (change.price === 0 && change.shipping === 0 && change.discountRate === null) return null;
  const units = unitsToMatchToday(pnl, change);
  if (units === null) return <p>{t.whatIf.never}</p>;
  if (Math.abs(units) < 0.005) return null;
  return <p>{units < 0 ? t.whatIf.canLose(fmt.percent(Math.min(1, -units))) : t.whatIf.mustGain(fmt.percent(units))}</p>;
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  text: string;
  onChange: (value: number) => void;
}

/** Works in whole percents so that a step of 0.01 never drifts. */
function Slider({ label, value, min, max, text, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className={styles.slider}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id} className="figures">
        {text}
      </output>
      <input
        id={id}
        className="slider"
        type="range"
        min={Math.round(min * 100)}
        max={Math.round(max * 100)}
        step={1}
        value={Math.round(value * 100)}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
    </div>
  );
}
