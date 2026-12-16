export type CsvCell = string | number | null;

const STARTS_FORMULA = /^[\s"\u200e\u200f\ufeff]*[=+\-@＝＋－＠]|^[\t\r\n]/;
/** Where a spreadsheet set to another separator starts a new cell, whatever the quotes around the text say. */
const AFTER_SEPARATOR = /(?<=[;\t\r\n])(?![;\t\r\n])/;

/**
 * Spreadsheets run a cell that starts with = + - @ (or a tab or line break before them) as a formula, and
 * product names come from other people's files. Such text gets an apostrophe in front, also in the middle
 * of a cell where Excel may split it; real numbers stay numbers.
 */
function cell(value: CsvCell): string {
  if (value === null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = value
    .split(AFTER_SEPARATOR)
    .map((part) => (STARTS_FORMULA.test(part) ? `'${part}` : part))
    .join('');
  return /[",;\t\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Starts with a byte order mark: without it Excel reads Arabic as Windows-1252. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return `\ufeff${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
