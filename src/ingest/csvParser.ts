export type Delimiter = ',' | ';' | '\t' | '|';
export const DELIMITERS: readonly Delimiter[] = [',', ';', '\t', '|'];

const QUOTE = 34;
const LF = 10;
const CR = 13;
/** A field this long means a quote was opened and never closed. Better to stop than to swallow the file. */
const LONGEST_FIELD = 100_000;

export class UnclosedQuoteError extends Error {
  constructor(readonly row: number) {
    super(`A quoted field that starts on row ${row} never ends`);
    this.name = 'UnclosedQuoteError';
  }
}

/**
 * Streaming CSV reader. It can be fed text cut at any point, including inside a quoted field, and calls
 * `onRow` with each row and its 1-based position in the file (blank lines are counted but not reported).
 */
export class CsvParser {
  private readonly separator: number;
  private fields: string[] = [];
  private value = '';
  private quoted = false;
  private insideQuotes = false;
  private justClosedQuote = false;
  private previousWasCr = false;
  private row = 1;

  constructor(
    delimiter: Delimiter,
    private readonly onRow: (fields: string[], row: number) => void,
  ) {
    this.separator = delimiter.charCodeAt(0);
  }

  push(chunk: string): void {
    let start = 0;
    for (let i = 0; i < chunk.length; i++) {
      const code = chunk.charCodeAt(i);
      if (this.insideQuotes) {
        if (code !== QUOTE) continue;
        this.value += chunk.slice(start, i);
        start = i + 1;
        this.insideQuotes = false;
        this.justClosedQuote = true;
        continue;
      }
      if (code === QUOTE) {
        if (this.justClosedQuote) {
          this.value += '"';
          this.insideQuotes = true;
          start = i + 1;
        } else if (!this.quoted && this.value === '' && i === start) {
          this.quoted = true;
          this.insideQuotes = true;
          start = i + 1;
        }
        this.justClosedQuote = false;
        this.previousWasCr = false;
        continue;
      }
      this.justClosedQuote = false;
      if (code === this.separator) {
        this.endField(chunk.slice(start, i));
        start = i + 1;
      } else if (code === LF && this.previousWasCr) {
        start = i + 1;
      } else if (code === LF || code === CR) {
        this.endField(chunk.slice(start, i));
        this.endRow();
        start = i + 1;
      }
      this.previousWasCr = code === CR;
    }
    this.value += chunk.slice(start);
    if (this.value.length > LONGEST_FIELD) throw new UnclosedQuoteError(this.row);
  }

  end(): void {
    if (this.insideQuotes) throw new UnclosedQuoteError(this.row);
    if (this.value !== '' || this.fields.length > 0) {
      this.endField('');
      this.endRow();
    }
  }

  private endField(tail: string): void {
    this.fields.push(this.value + tail);
    this.value = '';
    this.quoted = false;
  }

  private endRow(): void {
    const { fields, row } = this;
    this.fields = [];
    this.row++;
    if (fields.some((field) => field.trim() !== '')) this.onRow(fields, row);
  }
}

/** Reads the start of a file. A row cut off by the end of the sample is dropped. */
export function parseSample(text: string, delimiter: Delimiter, maxRows: number): { fields: string[]; row: number }[] {
  const rows: { fields: string[]; row: number }[] = [];
  const parser = new CsvParser(delimiter, (fields, row) => {
    if (rows.length < maxRows) rows.push({ fields, row });
  });
  try {
    parser.push(text);
  } catch (error) {
    if (!(error instanceof UnclosedQuoteError)) throw error;
  }
  return rows;
}

/** Throws when a quote is left open, which otherwise looks like a file without rows. */
export function assertQuotesClosed(text: string, delimiter: Delimiter): void {
  const parser = new CsvParser(delimiter, () => undefined);
  parser.push(text);
  parser.end();
}

/** The right delimiter is the one that splits the first lines into the most columns, consistently. */
export function detectDelimiter(text: string): Delimiter {
  const declared = /^sep=([,;\t|])\r?\n/i.exec(text)?.[1];
  if (declared) return declared as Delimiter;

  let best: Delimiter = ',';
  let bestScore = 0;
  for (const delimiter of DELIMITERS) {
    const widths = parseSample(text, delimiter, 25).map(({ fields }) => fields.length);
    const header = widths[0] ?? 1;
    if (header < 2) continue;
    const agreeing = widths.filter((width) => width === header).length / widths.length;
    const score = header * agreeing ** 2;
    if (score > bestScore) [best, bestScore] = [delimiter, score];
  }
  return best;
}
