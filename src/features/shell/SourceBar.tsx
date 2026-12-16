import { useState } from 'react';
import type { OpenBook } from '../../app/useStore';
import { CURRENCIES, type Currency } from '../../domain/assumptions';
import { useI18n } from '../../i18n/I18n';
import { Icon } from '../../ui/Icon';
import styles from './SourceBar.module.css';

interface SourceBarProps {
  book: OpenBook;
  onCurrency: (currency: Currency) => void;
  onKeep: () => Promise<boolean>;
  onRemove: () => void;
  onExport: () => void;
}

/** Which orders are on the page, what can be done with them, and the promise about where they stay. */
export function SourceBar({ book, onCurrency, onKeep, onRemove, onExport }: SourceBarProps) {
  const { t, fmt, currency } = useI18n();
  const [keepFailed, setKeepFailed] = useState(false);
  const { info, fileName, kept } = book;
  return (
    <div className={styles.bar}>
      <div>
        <p>
          <strong>{fileName ? <bdi>{fileName}</bdi> : t.source.sample}</strong>{' '}
          <span className="quiet">
            {[t.source.orders(info.orders, fmt.number(info.orders)), t.source.products(info.products, fmt.number(info.products)), fmt.range(info.range)].join(' · ')}
          </span>
        </p>
        <details className={styles.privacy}>
          <summary>
            <Icon name="lock" size={16} />
            <span>{t.source.privacy}</span> <span className="link">{t.source.privacyMore}</span>
          </summary>
          <p className="quiet">{t.source.privacyHow}</p>
        </details>
      </div>
      <div className={styles.actions}>
        {fileName && (
          <>
            {kept ? (
              <span className="quiet">{t.source.keptHere}</span>
            ) : (
              <button type="button" className="link" onClick={() => void onKeep().then((done) => setKeepFailed(!done))}>
                {t.source.keep}
              </button>
            )}
            <button type="button" className="link" onClick={onRemove}>
              {t.source.remove}
            </button>
          </>
        )}
        <label className={styles.currency}>
          {t.header.currency}
          <select className="field" value={currency} onChange={(event) => onCurrency(CURRENCIES[event.target.selectedIndex] ?? currency)}>
            {CURRENCIES.map((option) => (
              <option key={option}>{t.currencies[option].name}</option>
            ))}
          </select>
        </label>
        <button type="button" className={styles.action} onClick={onExport}>
          <Icon name="download" size={16} />
          {t.source.exportCsv}
        </button>
        <button type="button" className={styles.action} onClick={() => window.print()}>
          <Icon name="print" size={16} />
          {t.source.print}
        </button>
      </div>
      {keepFailed && <p role="alert">{t.source.keepFailed}</p>}
    </div>
  );
}
