import { type ReactNode, useState } from 'react';
import { Dialog } from '../ui/Dialog';
import type { Failure } from './api';
import { useCopy } from './copy';
import styles from './Form.module.css';
import { FailureMessage } from './FormMessage';
import type { Desk } from './useDesk';

interface QuestionProps {
  title: string;
  children: ReactNode;
  confirm: string;
  cancel?: string;
  desk: Desk;
  /** Resolves to null when it worked; the question then closes. */
  onConfirm: () => Promise<Failure | null>;
  onClose: () => void;
}

/** Asks before anything that cannot be undone. */
export function Question({ title, children, confirm, cancel, desk, onConfirm, onClose }: QuestionProps) {
  const copy = useCopy();
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  return (
    <Dialog title={title} closeLabel={copy.form.close} shape="question" onClose={onClose}>
      <p>{children}</p>
      {failure && <FailureMessage failure={failure} desk={desk} onReloaded={onClose} />}
      <div className={styles.actions}>
        <button
          type="button"
          className="button primary"
          aria-disabled={working}
          onClick={() => {
            if (working) return;
            setWorking(true);
            void onConfirm().then((problem) => {
              setWorking(false);
              setFailure(problem);
              if (!problem) onClose();
            });
          }}
        >
          {confirm}
        </button>
        <button type="button" className="button" onClick={onClose}>
          {cancel ?? copy.form.cancel}
        </button>
      </div>
    </Dialog>
  );
}
