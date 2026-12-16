import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Icon } from './Icon';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  closeLabel: string;
  /** A sheet attached to the end edge, a centred window, or a small one for a single question. */
  shape: 'sheet' | 'window' | 'question';
  onClose: () => void;
  children: ReactNode;
}

/** Native modal dialog: focus trapping, Escape and returning the focus come from the browser. */
export function Dialog({ title, closeLabel, shape, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // Clicking the backdrop is a shortcut for the close button and Escape, which are both available.
  useEffect(() => {
    const dialog = ref.current;
    const closeOnBackdrop = (event: MouseEvent): void => {
      if (event.target === dialog) onClose();
    };
    dialog?.addEventListener('mousedown', closeOnBackdrop);
    return () => dialog?.removeEventListener('mousedown', closeOnBackdrop);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${styles[shape]}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={({ currentTarget: dialog }) => {
        // Chrome closes a dialog on a repeated Escape without asking. Whoever opened it still decides.
        if (dialog.open) return;
        dialog.showModal();
        onClose();
      }}
    >
      <div className={styles.frame}>
        <header className={styles.header}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label={closeLabel}>
            <Icon name="close" />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
      </div>
    </dialog>
  );
}
