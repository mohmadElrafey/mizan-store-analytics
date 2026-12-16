import { DEFAULT_FIGURES } from '../domain/assumptions';
import { CATALOGUE } from './catalogue';
import type { SampleContent } from './content';

/** The store as it ships. Shown while nobody has saved another, and the target of "restore". */
export const DEFAULT_CONTENT: SampleContent = {
  products: CATALOGUE.map((row, index) => ({ id: index + 1, bulk: 0, returnPercent: 3.5, seasonBoost: 1, hidden: false, ...row })),
  campaigns: [
    { id: 1, code: 'RAMADAN10', from: '2026-02-16', to: '2026-03-08', offPercent: 10, usePercent: 50, busierPercent: 15, hidden: false },
    // Gives away a fifth of the price to people who were buying anyway.
    { id: 2, code: 'OCT20', from: '2026-10-04', to: '2026-10-20', offPercent: 20, usePercent: 74, busierPercent: 6, hidden: false },
    { id: 3, code: 'WHITE15', from: '2026-11-23', to: '2026-11-28', offPercent: 15, usePercent: 70, busierPercent: 210, hidden: false },
  ],
  store: {
    ordersPerDay: 10.6,
    shippingCharged: 45,
    freeShippingFrom: 1200,
    welcomeCode: 'HELLO5',
    welcomeOffPercent: 5,
    welcomeUsePercent: 7,
    assumptions: DEFAULT_FIGURES,
  },
  orders: [],
};
