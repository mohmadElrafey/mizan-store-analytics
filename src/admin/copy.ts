import { adminAr } from '../i18n/admin.ar';
import { adminEn, type AdminMessages } from '../i18n/admin.en';
import { useI18n } from '../i18n/I18n';
import type { Locale } from '../i18n/locale';

export const ADMIN_COPY: Record<Locale, AdminMessages> = { en: adminEn, ar: adminAr };
export const useCopy = (): AdminMessages => ADMIN_COPY[useI18n().locale];
