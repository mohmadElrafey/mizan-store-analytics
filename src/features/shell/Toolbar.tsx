import type { DatasetInfo } from '../../domain/coverage';
import { type PeriodId, PERIODS, periodAvailable } from '../../domain/period';
import { useI18n } from '../../i18n/I18n';
import type { Messages } from '../../i18n/en';
import { Segmented } from '../../ui/Segmented';
import styles from './Toolbar.module.css';

const SECTIONS: readonly (keyof Messages['nav'])[] = ['answer', 'decisions', 'products', 'trend', 'returns', 'stock', 'discounts'];

interface ToolbarProps {
  info: DatasetInfo;
  period: PeriodId;
  rangeText: string;
  onPeriod: (period: PeriodId) => void;
}

/** One period for the whole page, always within reach, plus a way to jump between sections. */
export function Toolbar({ info, period, rangeText, onPeriod }: ToolbarProps) {
  const { t } = useI18n();
  return (
    <div className={styles.toolbar}>
      <div className={styles.period}>
        <Segmented
          legend={t.period.label}
          value={period}
          onChange={onPeriod}
          options={PERIODS.map((id) => ({ value: id, label: t.period.names[id], disabled: !periodAvailable(id, info.range), hint: t.period.tooShort }))}
        />
        <span className={`${styles.range} quiet small`}>{rangeText}</span>
      </div>
      <nav aria-label={t.header.sections} className={styles.sections}>
        {SECTIONS.map((section) => (
          <a key={section} href={`#${section}`}>
            {t.nav[section]}
          </a>
        ))}
      </nav>
    </div>
  );
}
