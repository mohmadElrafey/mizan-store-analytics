import { useId } from 'react';
import { CURRENCIES } from '../../domain/assumptions';
import { useI18n } from '../../i18n/I18n';
import { type Field, FIELDS, type Mapping, missingFields } from '../../ingest/columns';
import { DELIMITERS } from '../../ingest/csvParser';
import { detectDateOrder, parseDate } from '../../ingest/dates';
import { ENCODINGS } from '../../ingest/encoding';
import { detectDecimalMark } from '../../ingest/numbers';
import { columnValues, type Format, type Inspection } from '../../ingest/readFile';
import type { Choices } from './importFlow';
import styles from './Import.module.css';

const GROUPS: readonly { name: 'groupMain' | 'groupMoney' | 'groupOther'; fields: readonly Field[] }[] = [
  { name: 'groupMain', fields: ['date', 'product', 'unitPrice', 'lineTotal', 'quantity', 'orderId', 'sku'] },
  { name: 'groupMoney', fields: ['unitCost', 'shippingCost', 'shippingCharged', 'fee', 'orderDiscount', 'lineDiscount', 'discountCode'] },
  { name: 'groupOther', fields: ['status', 'refund', 'stock'] },
];

interface MappingProps {
  fileName: string;
  inspection: Inspection;
  choices: Choices;
  onChoices: (choices: Choices) => void;
  onFormat: (forced: Partial<Format>) => void;
  onStart: () => void;
  onBack: () => void;
}

/** A column serves one field: giving it to another takes it away from the first. */
function assign(mapping: Mapping, field: Field, column: number | null): Mapping {
  const next: Mapping = {};
  for (const other of FIELDS) {
    const current = mapping[other];
    if (current !== undefined && other !== field && current !== column) next[other] = current;
  }
  if (column !== null) next[field] = column;
  return next;
}

export function ColumnMapping({ fileName, inspection, choices, onChoices, onFormat, onStart, onBack }: MappingProps) {
  const { t, fmt } = useI18n();
  const words = t.import;
  const { mapping, dateOrder, decimalMark, currency } = choices;
  const { headers, preview, samples, encoding, delimiter } = inspection;
  const missing = missingFields(mapping);

  const dates = columnValues(samples, mapping.date);
  const guess = detectDateOrder(dates);
  const firstDay = dates[0] === undefined ? null : parseDate(dates[0], dateOrder);

  const choose = (field: Field, column: number | null): void => {
    const next = assign(mapping, field, column);
    onChoices({
      ...choices,
      mapping: next,
      ...(field === 'date' && { dateOrder: detectDateOrder(columnValues(samples, next.date)).order }),
      ...((field === 'unitPrice' || field === 'lineTotal') && { decimalMark: detectDecimalMark(columnValues(samples, next.unitPrice ?? next.lineTotal)) }),
    });
  };
  const fieldOf = (column: number): Field | undefined => FIELDS.find((field) => mapping[field] === column);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (missing.length === 0) onStart();
      }}
    >
      <p className="quiet">{words.mapIntro(fileName)}</p>

      {/* A box that scrolls sideways has to be reachable by keyboard. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className={styles.previewWrap} role="region" aria-label={words.preview} tabIndex={0}>
        <table className={styles.preview}>
          <thead>
            <tr>
              {headers.map((header, column) => {
                const field = fieldOf(column);
                return (
                  <th key={column} scope="col" className={field ? styles.matched : undefined}>
                    <span>{field ? words.fields[field] : '\u00a0'}</span>
                    <bdi>{header}</bdi>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {preview.map((row, index) => (
              <tr key={index}>
                {headers.map((_, column) => (
                  <td key={column}>
                    <bdi>{row[column] ?? ''}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.groups}>
        {GROUPS.map(({ name, fields }) => (
          <fieldset key={name}>
            <legend>{words[name]}</legend>
            {fields.map((field) => (
              <Choice
                key={field}
                label={words.fields[field]}
                value={String(mapping[field] ?? '')}
                options={[{ value: '', label: words.notInFile }, ...headers.map((header, column) => ({ value: String(column), label: header || `#${column + 1}` }))]}
                onChange={(value) => choose(field, value === '' ? null : Number(value))}
              />
            ))}
          </fieldset>
        ))}
        <fieldset>
          <legend>{words.options}</legend>
          <Choice label={t.header.currency} value={currency} options={CURRENCIES.map((value) => ({ value, label: t.currencies[value].name }))} onChange={(value) => onChoices({ ...choices, currency: value })} />
          <Choice label={words.dateOrder} value={dateOrder} options={(['dmy', 'mdy'] as const).map((value) => ({ value, label: words.dateOrders[value] }))} onChange={(value) => onChoices({ ...choices, dateOrder: value })} />
          <Choice label={words.decimalMark} value={decimalMark} options={(['.', ','] as const).map((value) => ({ value, label: words.decimalMarks[value] }))} onChange={(value) => onChoices({ ...choices, decimalMark: value })} />
          <Choice label={words.delimiter} value={delimiter} options={DELIMITERS.map((value) => ({ value, label: words.delimiters[value] }))} onChange={(value) => onFormat({ delimiter: value })} />
          <Choice label={words.encoding} value={encoding} options={ENCODINGS.map((value) => ({ value, label: words.encodings[value] }))} onChange={(value) => onFormat({ encoding: value })} />
        </fieldset>
      </div>

      {guess.ambiguous && dates[0] !== undefined && firstDay !== null && <p className={styles.notice}>{words.ambiguousDates(dates[0], fmt.date(firstDay))}</p>}
      {missing.length > 0 && (
        <ul className={styles.problem} role="alert">
          {missing.map((field) => (
            <li key={field}>{words.missing[field]}</li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        <button type="submit" className="button primary" disabled={missing.length > 0}>
          {words.start}
        </button>
        <button type="button" className="link" onClick={onBack}>
          {words.back}
        </button>
      </div>
    </form>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div className={styles.choice}>
      <label htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} onChange={(event) => onChange(options[event.target.selectedIndex]?.value ?? value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
