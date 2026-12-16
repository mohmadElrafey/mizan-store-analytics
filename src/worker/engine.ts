import { analyse, trendFor } from '../domain/analysis';
import { type Assumptions, sanitizeAssumptions } from '../domain/assumptions';
import { describeDataset } from '../domain/coverage';
import { type CsvCell, toCsv } from '../domain/csv';
import type { Dataset } from '../domain/dataset';
import { buildLedger, type Ledger } from '../domain/ledger';
import { resolvePeriod } from '../domain/period';
import type { SkippedRow } from '../ingest/buildDataset';
import { inspectFile, readOrders } from '../ingest/readFile';
import type { SampleContent } from '../sample/content';
import { DEFAULT_CONTENT } from '../sample/defaults';
import { generateSampleCsv, templateCsv } from '../sample/generate';
import { prepareSample } from '../sample/orders';
import type { Api, Method } from './protocol';
import { loadCurrent, removeCurrent, saveCurrent } from './storage';

interface Context {
  signal: AbortSignal;
  progress: (fraction: number) => void;
}
type Handlers = { [M in Method]: (args: Api[M]['args'], context: Context) => Promise<Api[M]['result']> };

/** Holds the open dataset and its ledger. The page only ever receives totals, never the orders. */
export function createEngine(): Handlers {
  let dataset: Dataset | null = null;
  let ledger: Ledger | null = null;
  let ledgerKey = '';
  let sampleContent: SampleContent = DEFAULT_CONTENT;
  /** Counts what was opened or is being opened, so that a slow sample never replaces a file opened after it. */
  let opened = 0;
  let skipped: { headers: string[]; rows: SkippedRow[] } = { headers: [], rows: [] };

  const open = (next: Dataset): void => {
    dataset = next;
    ledger = null;
    opened++;
  };
  const current = (): Dataset => {
    if (!dataset) throw new Error('No dataset is open');
    return dataset;
  };
  /** Changing the period must not repost every order; changing an assumption must. */
  const ledgerFor = (assumptions: Assumptions): Ledger => {
    const key = JSON.stringify(assumptions);
    if (!ledger || key !== ledgerKey) {
      ledger = buildLedger(current(), assumptions);
      ledgerKey = key;
    }
    return ledger;
  };

  return {
    async loadSample({ locale, currency, content }) {
      const turn = ++opened;
      const file = new Blob([generateSampleCsv(locale, currency, content ?? DEFAULT_CONTENT)]);
      const { encoding, delimiter, mapping, dates, decimalMark } = await inspectFile(file);
      const { dataset: sample } = await readOrders(file, { encoding, delimiter }, { mapping, decimalMark, dateOrder: dates.order });
      if (!sample) throw new Error('The sample store is empty');
      if (turn !== opened) return null;
      sampleContent = content ?? DEFAULT_CONTENT;
      open(sample);
      return describeDataset(sample);
    },

    inspect: ({ file, forced }) => inspectFile(file, forced),

    async importFile({ file, format, options }, { signal, progress }) {
      const started = performance.now();
      const result = await readOrders(file, format, options, { signal, onProgress: progress });
      skipped = { headers: result.headers, rows: result.skipped };
      if (result.dataset) open(result.dataset);
      return {
        info: result.dataset && describeDataset(result.dataset),
        summary: result.summary,
        milliseconds: performance.now() - started,
      };
    },

    async analyse({ assumptions: raw, period }) {
      const assumptions = sanitizeAssumptions(raw);
      return analyse(current(), ledgerFor(assumptions), period, assumptions);
    },

    async productTrend({ key, assumptions, period }) {
      const { range } = resolvePeriod(period, current().range);
      return trendFor(current(), ledgerFor(sanitizeAssumptions(assumptions)), range, null, key);
    },

    async skippedRowsCsv({ rowLabel, reasonLabel, reasons }) {
      const rows: CsvCell[][] = skipped.rows.map(({ row, problem, fields }) => [row, reasons[problem], ...fields]);
      return toCsv([[rowLabel, reasonLabel, ...skipped.headers], ...rows]);
    },

    async sampleCsv({ locale, currency, template }) {
      return template ? templateCsv(locale, currency) : generateSampleCsv(locale, currency, sampleContent);
    },

    async save(meta) {
      await saveCurrent(meta, current());
      return null;
    },

    async restore() {
      const saved = await loadCurrent();
      if (!saved) {
        // The page now asks the server which sample store to show. The wait is put to use.
        setTimeout(prepareSample, 0);
        return null;
      }
      open(saved.dataset);
      return { meta: { ...saved.meta, assumptions: sanitizeAssumptions(saved.meta.assumptions) }, info: describeDataset(saved.dataset) };
    },

    async forget() {
      await removeCurrent();
      return null;
    },
  };
}
