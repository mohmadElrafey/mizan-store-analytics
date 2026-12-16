import { type DayRange, rangeLength } from './calendar';

/** Selling speed always comes from the last four weeks of the file, whatever period is on screen. */
export const VELOCITY_DAYS = 28;

export function velocityRange(file: DayRange): DayRange {
  return { from: Math.max(file.from, file.to - VELOCITY_DAYS + 1), to: file.to };
}

export interface StockLevel {
  stock: number;
  /** Pieces that left for good per day: returned pieces go back on the shelf. */
  perDay: number;
  /** Null when nothing sold recently, so stock never runs out at this speed. */
  coverDays: number | null;
}

export function stockLevel(stock: number, netUnitsSold: number, window: DayRange): StockLevel {
  const perDay = Math.max(0, netUnitsSold) / rangeLength(window);
  return { stock, perDay, coverDays: perDay > 0 ? Math.max(0, stock) / perDay : null };
}

/** Sales days lost if stock is ordered today: the shelf is empty from the last piece until delivery. */
export const daysWithoutStock = (level: StockLevel, restockDays: number): number =>
  level.coverDays === null ? 0 : Math.max(0, restockDays - level.coverDays);
