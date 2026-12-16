import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '../i18n/locale';
import { initialLocale, initialTheme, storeLocale, storeTheme, type Theme } from './settings';

/** Language and theme, remembered in this browser and shared by the site and the dashboard. */
export function usePreferences() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return {
    locale,
    theme,
    changeLocale: useCallback((next: Locale) => {
      setLocale(next);
      storeLocale(next);
    }, []),
    changeTheme: useCallback((next: Theme) => {
      setTheme(next);
      storeTheme(next);
    }, []),
  };
}
