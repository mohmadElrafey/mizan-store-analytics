import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { usePreferences } from '../app/usePreferences';
import header from '../features/shell/Header.module.css';
import { Logo } from '../features/shell/Logo';
import { I18nProvider } from '../i18n/I18n';
import type { AdminSample } from '../server/routes';
import { Icon } from '../ui/Icon';
import styles from './Admin.module.css';
import { type Failure, readSample, readSession, signOut } from './api';
import { ADMIN_COPY } from './copy';
import { DeskView } from './DeskView';
import { SignIn } from './SignIn';

type View = { name: 'loading' } | { name: 'notConfigured' } | { name: 'signIn' } | { name: 'failed'; error: Failure } | { name: 'desk'; opened: AdminSample };

async function findView(): Promise<View> {
  const session = await readSession();
  if (!session.ok) return { name: 'failed', error: session.error };
  if (!session.value.configured) return { name: 'notConfigured' };
  if (!session.value.signedIn) return { name: 'signIn' };
  const sample = await readSample();
  return sample.ok ? { name: 'desk', opened: sample.value } : { name: 'failed', error: sample.error };
}

export function AdminApp() {
  const { locale, theme, changeLocale, changeTheme } = usePreferences();
  const [view, setView] = useState<View>({ name: 'loading' });
  const copy = ADMIN_COPY[locale];
  const other = locale === 'ar' ? 'en' : 'ar';

  const open = useCallback(async () => setView(await findView()), []);
  useEffect(() => {
    void (async () => open())();
  }, [open]);

  return (
    <I18nProvider locale={locale} currency="EGP" meta={copy.meta}>
      <div className={styles.page}>
        <header className={`${header.header} ${styles.header}`}>
          <div className={header.brand}>
            <Logo />
            <span className={header.name}>{locale === 'ar' ? 'ميزان' : 'Mizan'}</span>
            <span className={`${header.tagline} quiet small`}>{copy.header.tagline}</span>
          </div>
          <div className={styles.tools}>
            <a className="link" href="/" target="_blank" rel="noopener">
              {copy.header.openSite}
            </a>
            {view.name === 'desk' && (
              // With unsaved edits the browser asks before the page goes.
              <button type="button" className="link" onClick={() => void signOut().then(() => window.location.reload())}>
                {copy.header.signOut}
              </button>
            )}
            <button type="button" className={header.language} lang={other} aria-label={copy.header.languageLabel} onClick={() => changeLocale(other)}>
              {copy.header.language}
            </button>
            <button type="button" className="icon-button" aria-label={theme === 'dark' ? copy.header.theme.light : copy.header.theme.dark} onClick={() => changeTheme(theme === 'dark' ? 'light' : 'dark')}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
          </div>
        </header>
        {view.name === 'loading' && <Centre>{copy.loading}</Centre>}
        {view.name === 'failed' && (
          <Notice title={copy.errors[view.error]}>
            <button type="button" className="button" onClick={() => void open()}>
              {copy.retry}
            </button>
          </Notice>
        )}
        {view.name === 'notConfigured' && (
          <Notice title={copy.notConfigured.title} intro={copy.notConfigured.body}>
            <ul className={styles.variables}>
              <li>
                <code>ADMIN_PASSWORD</code> {copy.notConfigured.password}
              </li>
              <li>
                <code>SESSION_SECRET</code> {copy.notConfigured.secret}
              </li>
              <li>
                <code>DATABASE_URL</code> {copy.notConfigured.database}
              </li>
            </ul>
          </Notice>
        )}
        {view.name === 'signIn' && (
          <Notice title={copy.signIn.title} intro={copy.signIn.intro}>
            <SignIn onSignedIn={() => void open()} />
          </Notice>
        )}
        {view.name === 'desk' && <DeskView opened={view.opened} />}
      </div>
    </I18nProvider>
  );
}

function Centre({ children }: { children: ReactNode }) {
  return (
    <p className={styles.centre} role="status">
      {children}
    </p>
  );
}

function Notice({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className={styles.notice}>
      <h1>{title}</h1>
      {intro && <p className="quiet">{intro}</p>}
      {children}
    </main>
  );
}
