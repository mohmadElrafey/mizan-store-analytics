import type { Analysis, Trend } from '../domain/analysis';
import type { Assumptions, Currency } from '../domain/assumptions';
import type { DatasetInfo } from '../domain/coverage';
import type { PeriodId } from '../domain/period';
import type { Locale } from '../i18n/locale';
import type { ReadOptions, ReadSummary, RowProblem } from '../ingest/buildDataset';
import type { Format, Inspection } from '../ingest/readFile';

export interface SavedMeta {
  fileName: string;
  currency: Currency;
  assumptions: Assumptions;
}

export interface ImportOutcome {
  /** Null when no row could be used; the previous dataset then stays in place. */
  info: DatasetInfo | null;
  summary: ReadSummary;
  milliseconds: number;
}

/** Every request the page can make, with its arguments and its answer. */
export interface Api {
  loadSample: { args: { locale: Locale; currency: Currency }; result: DatasetInfo };
  inspect: { args: { file: Blob; forced: Partial<Format> }; result: Inspection };
  importFile: { args: { file: Blob; format: Format; options: ReadOptions }; result: ImportOutcome };
  analyse: { args: { assumptions: Assumptions; period: PeriodId }; result: Analysis };
  productTrend: { args: { key: string; assumptions: Assumptions; period: PeriodId }; result: Trend };
  skippedRowsCsv: { args: { rowLabel: string; reasonLabel: string; reasons: Record<RowProblem, string> }; result: string };
  sampleCsv: { args: { locale: Locale; currency: Currency; template: boolean }; result: string };
  save: { args: SavedMeta; result: null };
  restore: { args: null; result: { meta: SavedMeta; info: DatasetInfo } | null };
  forget: { args: null; result: null };
}
export type Method = keyof Api;

export type Request = { [M in Method]: { id: number; method: M; args: Api[M]['args'] } }[Method];
export type ToWorker = Request | { cancel: number };

export type ErrorCode = 'cancelled' | 'unclosedQuote' | 'tooManyRows' | 'storage' | 'unexpected';
export type FromWorker =
  | { id: number; progress: number }
  | { id: number; result: unknown }
  | { id: number; error: ErrorCode; detail?: number };
