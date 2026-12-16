import type { Theme } from '../../app/settings';
import { useI18n } from '../../i18n/I18n';
import type { Locale } from '../../i18n/locale';
import { Icon } from '../../ui/Icon';
import styles from './Header.module.css';
import { Logo } from './Logo';

interface HeaderProps {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onLocale: (locale: Locale) => void;
  onOpenFile: () => void;
}

export function Header({ theme, onTheme, onLocale, onOpenFile }: HeaderProps) {
  const { t, locale } = useI18n();
  const other: Locale = locale === 'ar' ? 'en' : 'ar';
  return (
    <header className={styles.header}>
      <a className={styles.skip} href="#answer">
        {t.header.skip}
      </a>
      <div className={styles.brand}>
        <Logo />
        <span className={styles.name}>{locale === 'ar' ? 'ميزان' : 'Mizan'}</span>
        <span className={`${styles.tagline} quiet small`}>{t.header.tagline}</span>
      </div>
      <div className={styles.tools}>
        <button type="button" className={styles.language} lang={other} aria-label={t.header.switchLanguageLabel} onClick={() => onLocale(other)}>
          {t.header.switchLanguage}
        </button>
        <button type="button" className="icon-button" aria-label={theme === 'dark' ? t.header.themeLight : t.header.themeDark} onClick={() => onTheme(theme === 'dark' ? 'light' : 'dark')}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        <button type="button" className="button primary" onClick={onOpenFile}>
          <Icon name="file" />
          <span className={styles.long}>{t.header.openFile}</span>
          <span className={styles.short}>{t.header.openFileShort}</span>
        </button>
      </div>
    </header>
  );
}
