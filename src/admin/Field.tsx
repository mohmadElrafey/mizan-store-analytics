import { createContext, type ReactNode, use, useId } from 'react';
import type { AdminMessages } from '../i18n/admin.en';
import type { Formatter } from '../i18n/format';
import { useI18n } from '../i18n/I18n';
import { useCopy } from './copy';
import type { Mistake } from './edit';
import styles from './Form.module.css';

export function mistakeText(mistake: Mistake, copy: AdminMessages, fmt: Formatter): string {
  if ('problem' in mistake) return copy.problems[mistake.problem];
  const value = fmt.number(mistake.value, 2);
  switch (mistake.limit) {
    case 'number':
    case 'whole':
    case 'decimals':
    case 'other':
      return copy.limits[mistake.limit];
    case 'shortest':
      return copy.limits.shortest(mistake.value, value);
    default:
      return copy.limits[mistake.limit](value);
  }
}

/** The corrections a form is asking for, by field name. Fields find their own. */
export const MistakesContext = createContext<Record<string, Mistake>>({});

interface FieldProps {
  /** The path of the value inside the edited part: "sku", "lines.0.quantity". */
  name: string;
  label: string;
  hint?: string | undefined;
  unit?: string;
  wide?: boolean;
}
interface Wiring {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': boolean;
}

function Field({ name, label, hint, unit, wide = false, children }: FieldProps & { children: (wiring: Wiring) => ReactNode }) {
  const copy = useCopy();
  const { fmt } = useI18n();
  const id = useId();
  const mistake = use(MistakesContext)[name];
  const described = [mistake && `${id}-mistake`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <label htmlFor={id}>{label}</label>
      <span className={styles.control}>
        {children({ id, 'aria-describedby': described || undefined, 'aria-invalid': mistake !== undefined })}
        {unit && <span className="quiet small">{unit}</span>}
      </span>
      {mistake && (
        <p id={`${id}-mistake`} className={styles.mistake}>
          {mistakeText(mistake, copy, fmt)}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="quiet small">
          {hint}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  kind?: 'text' | 'number' | 'code' | 'date';
  /** The language of the text itself, which may differ from the page's. */
  lang?: 'en' | 'ar';
  disabled?: boolean;
  min?: string;
  max?: string;
}

export function TextField({ value, onChange, kind = 'text', lang, disabled = false, min, max, ...field }: TextFieldProps) {
  return (
    <Field {...field}>
      {(wiring) => (
        <input
          {...wiring}
          className={`field ${kind === 'number' ? `${styles.number} figures` : ''}`}
          type={kind === 'date' ? 'date' : 'text'}
          inputMode={kind === 'number' ? 'decimal' : undefined}
          autoComplete="off"
          spellCheck={kind === 'text'}
          lang={lang}
          dir={kind === 'code' ? 'ltr' : lang && (lang === 'ar' ? 'rtl' : 'ltr')}
          disabled={disabled}
          min={min}
          max={max}
          value={value}
          onChange={(event) => onChange(kind === 'code' ? event.target.value.toUpperCase() : event.target.value)}
        />
      )}
    </Field>
  );
}

interface SelectFieldProps<T extends string> extends FieldProps {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function SelectField<T extends string>({ value, options, onChange, ...field }: SelectFieldProps<T>) {
  return (
    <Field {...field}>
      {(wiring) => (
        <select {...wiring} className="field" value={value} onChange={(event) => onChange(options[event.target.selectedIndex]?.value ?? value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function CheckField({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className={`${styles.check} ${styles.wide}`}>
      <input id={id} type="checkbox" checked={checked} aria-describedby={hint && `${id}-hint`} onChange={(event) => onChange(event.target.checked)} />
      <div>
        <label htmlFor={id}>{label}</label>
        {hint && (
          <p id={`${id}-hint`} className="quiet small">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

export function FieldGroup({ title, intro, children }: { title?: string; intro?: string; children: ReactNode }) {
  return (
    <fieldset className={styles.group}>
      {title && <legend>{title}</legend>}
      {intro && <p className="quiet small">{intro}</p>}
      <div className={styles.grid}>{children}</div>
    </fieldset>
  );
}
