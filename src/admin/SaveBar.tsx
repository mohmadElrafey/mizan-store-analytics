import { useI18n } from '../i18n/I18n';
import { Icon } from '../ui/Icon';
import styles from './Admin.module.css';
import { useCopy } from './copy';
import type { Desk, LastSave } from './useDesk';
import { useMeasured } from './useMeasured';

/** Stays after every save until it is closed: it is live, what it did to the headline, and the way there. */
export function SaveBar({ desk }: { desk: Desk }) {
  const copy = useCopy();
  if (!desk.saving && !desk.lastSave) return null;
  return (
    <div className={styles.saveBar} role="status">
      {desk.saving || !desk.lastSave ? (
        <p>{copy.saved.saving}</p>
      ) : (
        <>
          <p>
            <strong>{desk.lastSave.restored ? copy.saved.restored : copy.saved.title}</strong> <Effect {...desk.lastSave} />
          </p>
          <a className="button" href="/" target="_blank" rel="noopener">
            {copy.saved.see}
          </a>
          <button type="button" className="icon-button" onClick={desk.dismissSave} aria-label={copy.saved.dismiss}>
            <Icon name="close" size={16} />
          </button>
        </>
      )}
    </div>
  );
}

function Effect({ before, after }: LastSave) {
  const copy = useCopy();
  const { fmt } = useI18n();
  const was = useMeasured(before)?.kept;
  const is = useMeasured(after)?.kept;
  if (was === undefined || is === undefined) return copy.saved.measuring;
  return was === is ? copy.saved.same(fmt.hundredths(is)) : copy.saved.changed(fmt.hundredths(was), fmt.hundredths(is));
}
