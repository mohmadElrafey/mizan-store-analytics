import type { Locale } from './locale';

export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const RULES: Record<Locale, Intl.PluralRules> = { en: new Intl.PluralRules('en'), ar: new Intl.PluralRules('ar') };

/** Forms contain "#" where the number goes; Arabic one and two usually leave it out. */
export function plural(locale: Locale, count: number, formatted: string, forms: PluralForms): string {
  return (forms[RULES[locale].select(count)] ?? forms.other).replace('#', formatted);
}

/** Wraps a name from a file so that its direction cannot disturb the sentence around it. */
export const isolate = (text: string): string => `\u2068${text}\u2069`;
