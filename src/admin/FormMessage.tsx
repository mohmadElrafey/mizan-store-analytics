import { useI18n } from '../i18n/I18n';
import type { Failure } from './api';
import { useCopy } from './copy';
import type { Mistakes } from './edit';
import { mistakeText } from './Field';
import styles from './Form.module.css';
import type { Desk } from './useDesk';

/** Why nothing was saved, with the way out where there is one. */
export function FailureMessage({ failure, desk, onReloaded }: { failure: Failure; desk: Desk; onReloaded?: () => void }) {
  const copy = useCopy();
  return (
    <div className={styles.failure} role="alert">
      <p>{copy.errors[failure]}</p>
      {failure === 'conflict' && (
        <button type="button" className="button" onClick={() => void desk.reload().then((problem) => !problem && onReloaded?.())}>
          {copy.loadLatest}
        </button>
      )}
    </div>
  );
}

/** Sits next to the save button: the fields say what is wrong, this says that something is. */
export function MistakesSummary({ mistakes: { fields, other } }: { mistakes: Mistakes }) {
  const copy = useCopy();
  const { fmt } = useI18n();
  const count = Object.keys(fields).length;
  if (count === 0 && !other) return null;
  return (
    <p className={styles.mistake} role="alert">
      {count > 0 ? copy.form.fix(count, fmt.number(count)) : other && mistakeText(other, copy, fmt)}
    </p>
  );
}
