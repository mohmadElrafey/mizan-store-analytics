import { type ReactNode, useState } from 'react';
import { Dialog } from '../ui/Dialog';
import { useCopy } from './copy';
import { type ListName, type Mistake, type NewItem, nextId, withItem } from './edit';
import { MistakesContext } from './Field';
import styles from './Form.module.css';
import { FailureMessage, MistakesSummary } from './FormMessage';
import { Question } from './Question';
import type { Desk } from './useDesk';
import { useForm } from './useForm';

interface EditSheetProps<L extends ListName, Draft> {
  desk: Desk;
  list: L;
  /** Null for a new one. Its id is chosen when it is saved, after whatever other tabs added. */
  id: number | null;
  title: string;
  initial: Draft;
  read: (draft: Draft) => NewItem<L>;
  check?: (draft: Draft) => Record<string, Mistake>;
  onClose: () => void;
  children: (draft: Draft, set: (change: Partial<Draft>) => void) => ReactNode;
}

/** The form of one product, discount or order. Saving puts it on the site at once. */
export function EditSheet<L extends ListName, Draft extends object>({ desk, list, id, title, initial, read, check, onClose, children }: EditSheetProps<L, Draft>) {
  const copy = useCopy();
  const [leaving, setLeaving] = useState(false);
  // The list behind the form may change; what the form started from may not.
  const [start] = useState(initial);
  const form = useForm<Draft>({
    desk,
    initial: start,
    apply: (content, draft) => withItem(content, list, { ...read(draft), id: id ?? nextId(content, list) }),
    part: (content) => [list, id === null ? content[list].length - 1 : content[list].findIndex((item) => item.id === id)],
    check,
  });
  const close = (): void => (form.dirty ? setLeaving(true) : onClose());

  return (
    <Dialog title={title} closeLabel={copy.form.close} shape="sheet" onClose={close}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!form.saving) void form.submit(event.currentTarget).then((live) => live && onClose());
        }}
      >
        <MistakesContext value={form.mistakes.fields}>{children(form.draft, form.set)}</MistakesContext>
        <div className={styles.sheetFoot}>
          <MistakesSummary mistakes={form.mistakes} />
          {form.failure && <FailureMessage key={form.failure} failure={form.failure} desk={desk} />}
          <div className={styles.actions}>
            <button type="submit" className="button primary" aria-disabled={form.saving}>
              {form.saving ? copy.saved.saving : copy.form.save}
            </button>
            <button type="button" className="button" onClick={close}>
              {copy.form.cancel}
            </button>
          </div>
        </div>
      </form>
      {leaving && (
        <Question title={copy.form.unsavedTitle} confirm={copy.form.discard} cancel={copy.form.keep} desk={desk} onConfirm={async () => (onClose(), null)} onClose={() => setLeaving(false)}>
          {copy.form.unsavedBody}
        </Question>
      )}
    </Dialog>
  );
}
