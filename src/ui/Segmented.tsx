import { useId } from 'react';
import styles from './Segmented.module.css';

interface Option<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  hint?: string;
}

/** A small set of exclusive choices, built on radio buttons so the keyboard works as expected. */
export function Segmented<T extends string>(props: { legend: string; options: readonly Option<T>[]; value: T; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset className={styles.group}>
      <legend className="visually-hidden">{props.legend}</legend>
      {props.options.map(({ value, label, disabled = false, hint }) => (
        <label key={value} className={styles.option} title={disabled ? hint : undefined}>
          <input type="radio" name={name} value={value} checked={props.value === value} disabled={disabled} onChange={() => props.onChange(value)} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
