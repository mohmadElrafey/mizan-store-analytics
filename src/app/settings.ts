import { CURRENCIES, type Currency } from '../domain/assumptions';
import { type Locale, LOCALES } from '../i18n/locale';

/** Also read by public/boot.js before the first paint; keep the keys in step. */
const KEYS = { locale: 'mizan.locale', theme: 'mizan.theme', currency: 'mizan.currency' } as const;

export type Theme = 'light' | 'dark';

function read<T extends string>(key: string, allowed: readonly T[]): T | null {
  try {
    const value = localStorage.getItem(key);
    return allowed.find((option) => option === value) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse storage; the choice then lasts until the page is closed.
  }
}

export const initialLocale = (): Locale =>
  read(KEYS.locale, LOCALES) ?? (navigator.language.toLowerCase().startsWith('ar') ? 'ar' : 'en');
export const initialTheme = (): Theme => read(KEYS.theme, ['light', 'dark']) ?? 'light';
export const initialCurrency = (): Currency => read(KEYS.currency, CURRENCIES) ?? 'EGP';

export const storeLocale = (value: Locale): void => write(KEYS.locale, value);
export const storeTheme = (value: Theme): void => write(KEYS.theme, value);
export const storeCurrency = (value: Currency): void => write(KEYS.currency, value);
