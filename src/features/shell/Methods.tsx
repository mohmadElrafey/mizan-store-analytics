import { useI18n } from '../../i18n/I18n';
import styles from './Methods.module.css';

export function Methods() {
  const { t } = useI18n();
  return (
    <footer className={styles.footer}>
      <details>
        <summary>{t.methods.title}</summary>
        <dl>
          {t.methods.items.map(([term, text]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd className="quiet">{text}</dd>
            </div>
          ))}
        </dl>
      </details>
      <p className="quiet small">{t.footer}</p>
    </footer>
  );
}
