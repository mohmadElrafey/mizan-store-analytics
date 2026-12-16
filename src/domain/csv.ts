export type CsvCell = string | number | null;

/**
 * Spreadsheets run a cell that starts with = + - @ (or a tab or line break before them) as a formula, and
 * product names come from other people's files. Text gets a leading apostrophe; real numbers stay numbers.
 */
function cell(value: CsvCell): string {
  if (value === null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = /^[\s\u200e\u200f\ufeff]*[=+\-@＝＋－＠]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",;\t\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Starts with a byte order mark: without it Excel reads Arabic as Windows-1252. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return `\ufeff${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
