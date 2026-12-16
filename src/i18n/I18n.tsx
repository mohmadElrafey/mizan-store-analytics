import { createContext, type ReactNode, use, useEffect, useMemo } from 'react';
import type { Currency } from '../domain/assumptions';
import { ar } from './ar';
import { en, type Messages } from './en';
import { createFormatter, type Formatter } from './format';
import type { Locale } from './locale';

export interface I18n {
  locale: Locale;
  currency: Currency;
  rtl: boolean;
  t: Messages;
  fmt: Formatter;
}

const MESSAGES: Record<Locale, Messages> = { en, ar };
const I18nContext = createContext<I18n | null>(null);

interface I18nProviderProps {
  locale: Locale;
  currency: Currency;
  /** The page's own title and description, when it is not the site itself. */
  meta?: Messages['meta'];
  children: ReactNode;
}

export function I18nProvider({ locale, currency, meta, children }: I18nProviderProps) {
  const value = useMemo<I18n>(
    () => ({ locale, currency, rtl: locale === 'ar', t: MESSAGES[locale], fmt: createFormatter(locale, currency) }),
    [locale, currency],
  );

  // The first numbers and dates of a language are slow to set up. The page has time for it now, while the
  // worker reads the orders, and not when the figures arrive.
  useEffect(() => {
    value.fmt.number(0);
    value.fmt.date(0);
  }, [value]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = value.rtl ? 'rtl' : 'ltr';
    const { title, description } = meta ?? value.t.meta;
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [locale, value, meta]);

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18n {
  const value = use(I18nContext);
  if (!value) throw new Error('useI18n needs an I18nProvider above it');
  return value;
}
