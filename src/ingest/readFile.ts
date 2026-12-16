import type { Dataset } from '../domain/dataset';
import { DatasetBuilder, type ReadOptions, type ReadSummary, type SkippedRow } from './buildDataset';
import { type Mapping, detectMapping } from './columns';
import { assertQuotesClosed, CsvParser, type Delimiter, detectDelimiter, parseSample } from './csvParser';
import { type DateOrderGuess, detectDateOrder } from './dates';
import { detectEncoding, type Encoding } from './encoding';
import { type DecimalMark, detectDecimalMark } from './numbers';
import { cleanText } from './text';

const SAMPLE_BYTES = 1_000_000;
const SAMPLE_ROWS = 2_000;
const PREVIEW_ROWS = 5;
/** The page draws every column many times, so a file of nothing but commas would freeze it. */
const MOST_COLUMNS = 1_000;

export interface Format {
  encoding: Encoding;
  delimiter: Delimiter;
}

export interface Inspection extends Format {
  headers: string[];
  preview: string[][];
  mapping: Mapping;
  dates: DateOrderGuess;
  decimalMark: DecimalMark;
  /** A few more values per column, to re-check the date order when the person picks another column. */
  samples: string[][];
}

/** Looks at the start of the file and proposes how to read it. Anything passed in `forced` is respected. */
export async function inspectFile(file: Blob, forced: Partial<Format> = {}): Promise<Inspection> {
  const isWholeFile = file.size <= SAMPLE_BYTES;
  const bytes = new Uint8Array(await file.slice(0, SAMPLE_BYTES).arrayBuffer());
  const encoding = forced.encoding ?? detectEncoding(bytes, isWholeFile);
  const text = new TextDecoder(encoding).decode(bytes);
  // The last line of a cut sample is half a line; end it only when the file itself ends here.
  const complete = isWholeFile ? `${text}\n` : text;
  const delimiter = forced.delimiter ?? detectDelimiter(complete);

  const rows = parseSample(complete, delimiter, SAMPLE_ROWS)
    .map(({ fields }) => fields)
    .filter((fields, index) => !(index === 0 && isSeparatorHint(fields, delimiter)));
  if (isWholeFile && rows.length < 2) assertQuotesClosed(complete, delimiter);
  const headers = (rows.shift() ?? []).map(cleanText);
  if (headers.length > MOST_COLUMNS) throw new Error(`The file has ${headers.length} columns`);
  const mapping = detectMapping(headers, rows);
  const samples = rows.slice(0, 500);
  return {
    encoding,
    delimiter,
    headers,
    preview: rows.slice(0, PREVIEW_ROWS),
    mapping,
    dates: detectDateOrder(columnValues(rows, mapping.date)),
    decimalMark: detectDecimalMark([
      ...columnValues(rows, mapping.unitPrice ?? mapping.lineTotal),
      ...columnValues(rows, mapping.shippingCharged),
    ]),
    samples,
  };
}

export const columnValues = (rows: readonly (readonly string[])[], column: number | undefined): string[] =>
  column === undefined ? [] : rows.map((row) => row[column] ?? '').filter((value) => value.trim() !== '');

/** Excel's "sep=;" first line, which a parser sees as "sep=" plus an empty field. */
const isSeparatorHint = (fields: readonly string[], delimiter: Delimiter): boolean =>
  cleanText(fields.join(delimiter)).toLowerCase().startsWith('sep=') && fields.length <= 2;

export interface ReadResult {
  dataset: Dataset | null;
  summary: ReadSummary;
  skipped: SkippedRow[];
  headers: string[];
}

const YIELD_EVERY_MS = 50;
const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Streams the file through the decoder, the parser and the builder, keeping only the compact dataset.
 * Awaiting the stream is not enough to let a cancel message in: its chunks resolve ahead of the
 * worker's message queue, so the loop hands over a whole task every few chunks.
 */
export async function readOrders(
  file: Blob,
  format: Format,
  options: ReadOptions,
  hooks: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<ReadResult> {
  const builder = new DatasetBuilder(options);
  let headers: string[] | null = null;
  const parser = new CsvParser(format.delimiter, (fields, row) => {
    if (headers) builder.addRow(fields, row);
    else if (!(row === 1 && isSeparatorHint(fields, format.delimiter))) headers = fields.map(cleanText);
  });

  const decoder = new TextDecoder(format.encoding);
  const reader = file.stream().getReader();
  let bytesRead = 0;
  let lastYield = performance.now();
  try {
    for (;;) {
      hooks.signal?.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
      bytesRead += value.byteLength;
      hooks.onProgress?.(file.size > 0 ? bytesRead / file.size : 1);
      if (performance.now() - lastYield > YIELD_EVERY_MS) {
        await nextTask();
        lastYield = performance.now();
      }
    }
    parser.push(decoder.decode());
    parser.end();
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  }
  return { dataset: builder.finish(), summary: builder.summary, skipped: builder.skippedRows, headers: headers ?? [] };
}
