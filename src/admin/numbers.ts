import { parseQuantity } from '../ingest/numbers';

/** Text to number, in Latin or Arabic digits. NaN makes the field ask for a number. */
export const toNumber = (text: string): number => parseQuantity(text) ?? NaN;
