import { foldText } from './text';

export type LineStatus = 'sold' | 'returned' | 'cancelled' | 'unknown';

// Checked in this order on folded text, so "تم الاسترجاع" is a return although "تم" alone means done.
const RULES: readonly (readonly [LineStatus, RegExp])[] = [
  ['sold', /partial|جزئي|not returned|unfulfilled/],
  ['returned', /return|refund|rto|مرتجع|مسترجع|مسترد|استرجاع|استرداد|ارجاع|رفض الاستلام|refused/],
  ['cancelled', /cancel|void|failed|expired|abandon|ملغ|الغاء|فشل/],
  [
    'sold',
    /paid|fulfil|deliver|complet|ship|process|pending|open|new|authorized|sold|confirm|transit|مدفوع|تم|مكتمل|توصيل|شحن|تجهيز|تنفيذ|انتظار|جديد|مباع|قيد|منفذ/,
  ],
];

export function readStatus(text: string): LineStatus {
  const folded = foldText(text);
  if (folded === '') return 'sold';
  return RULES.find(([, pattern]) => pattern.test(folded))?.[0] ?? 'unknown';
}
