import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import styles from './Admin.module.css';

/** One part of the dashboard: what it holds, and the button that adds to it. */
export function Panel({ title, intro, add, onAdd, children }: { title: string; intro: string; add: string; onAdd: () => void; children: ReactNode }) {
  return (
    <>
      <header className={styles.panelHead}>
        <div>
          <h2>{title}</h2>
          <p className="quiet">{intro}</p>
        </div>
        <button type="button" className="button primary" onClick={onAdd}>
          <Icon name="plus" />
          {add}
        </button>
      </header>
      {children}
    </>
  );
}
