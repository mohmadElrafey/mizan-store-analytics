import { useId, useState } from 'react';
import { type Assumptions, LIMITS, type NumericAssumption } from '../../domain/assumptions';
import { type DatasetInfo, originOf } from '../../domain/coverage';
import { useI18n } from '../../i18n/I18n';
import { parseQuantity } from '../../ingest/numbers';
import styles from './AssumptionsPanel.module.css';

const ROWS: readonly NumericAssumption[] = ['productCostPercent', 'shippingPerOrder', 'feePercent', 'returnHandling', 'resellablePercent', 'adsPerMonth', 'restockDays'];

const isMoney = (key: NumericAssumption): key is 'shippingPerOrder' | 'returnHandling' | 'adsPerMonth' =>
  key === 'shippingPerOrder' || key === 'returnHandling' || key === 'adsPerMonth';

interface PanelProps {
  info: DatasetInfo;
  assumptions: Assumptions;
  /** What is left of 100, repeated here because on a phone the figure is off screen. */
  kept: string;
  onChange: (next: Assumptions) => void;
  onReset: () => void;
}

export function AssumptionsPanel({ info, assumptions, kept, onChange, onReset }: PanelProps) {
  const { t } = useI18n();
  return (
    <aside className={styles.panel} aria-labelledby="assumptions-title">
      <header className={styles.header}>
        <h2 id="assumptions-title">{t.assumptions.title}</h2>
        <p className="quiet small">{t.assumptions.intro}</p>
        <p className={`${styles.live} figures`} aria-live="polite">
          {t.assumptions.live(kept)}
        </p>
      </header>
      {ROWS.map((key) => (
        <AssumptionRow key={key} name={key} info={info} assumptions={assumptions} onChange={onChange} />
      ))}
      <button type="button" className="link small" onClick={onReset}>
        {t.assumptions.reset}
      </button>
    </aside>
  );
}

function AssumptionRow({ name: key, info, assumptions, onChange }: { name: NumericAssumption } & Pick<PanelProps, 'info' | 'assumptions' | 'onChange'>) {
  const { t, fmt, currency } = useI18n();
  const id = useId();
  const origin = originOf(key, info, assumptions);
  const fileOnly = origin.from === 'file';

  const set = (value: number): void => onChange({ ...assumptions, [key]: value });
  const { min, max, step } = LIMITS[key];
  const value = assumptions[key];
  const divisor = isMoney(key) ? 100 : 1;
  const unit = isMoney(key) ? t.currencies[currency].unit : t.assumptions.units[key];

  return (
    <div className={styles.row}>
      <div className={styles.name}>
        <label htmlFor={fileOnly ? undefined : id}>{t.assumptions.names[key]}</label>
        {!fileOnly && (
          <span className={styles.value}>
            <NumberInput id={id} value={value / divisor} min={min / divisor} onChange={(next) => set(Math.round(next * divisor * 100) / 100)} />
            <span className="quiet small">{unit}</span>
          </span>
        )}
      </div>
      {!fileOnly && (
        <input
          className="slider"
          type="range"
          aria-label={t.assumptions.names[key]}
          aria-valuetext={`${fmt.number(value / divisor, 2)} ${unit}`}
          min={min}
          max={Math.max(max, value)}
          step={step}
          value={value}
          onChange={(event) => set(Number(event.target.value))}
        />
      )}
      {origin.from !== 'assumption' && (
        <div className={styles.origin}>
          <span className={fileOnly ? styles.fact : styles.guess}>
            {origin.from === 'overridden' ? t.assumptions.assumed : fileOnly ? t.assumptions.fromFile : t.assumptions.fromFileFor(fmt.number(origin.coverage.known), fmt.number(origin.coverage.total))}
          </span>
          <button type="button" className="link" onClick={() => onChange({ ...assumptions, [origin.override]: origin.from !== 'overridden' })}>
            {origin.from === 'overridden' ? t.assumptions.useFile : t.assumptions.override}
          </button>
        </div>
      )}
      {key === 'adsPerMonth' && value === 0 && <p className={styles.nudge}>{t.assumptions.adsEmpty}</p>}
    </div>
  );
}

/** Lets the owner clear the field and type freely; only a complete number is passed on. */
function NumberInput({ id, value, min, onChange }: { id: string; value: number; min: number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (): void => {
    const next = draft === null ? null : parseQuantity(draft);
    if (next !== null && next >= min && next !== value) onChange(next);
    setDraft(null);
  };
  return (
    <input
      id={id}
      className={`${styles.input} field figures`}
      type="text"
      inputMode="decimal"
      value={draft ?? String(value)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
      }}
    />
  );
}
