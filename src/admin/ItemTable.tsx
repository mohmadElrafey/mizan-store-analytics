import type { ReactNode } from 'react';
import { Icon, type IconName } from '../ui/Icon';
import { useCopy } from './copy';
import styles from './ItemTable.module.css';

export interface Column<T> {
  head: string;
  cell: (item: T) => ReactNode;
}
export interface RowAction {
  icon: IconName;
  label: string;
  /** Kept in place and focusable when it has nothing to do, so the keyboard does not lose its spot. */
  idle?: boolean;
  run: () => void | Promise<void>;
}

interface ItemTableProps<T> {
  label: string;
  items: readonly T[];
  nameHead: string;
  name: (item: T) => ReactNode;
  /** Under the name: a product code, or why the row is not on the site. */
  note?: (item: T) => ReactNode;
  muted?: (item: T) => boolean;
  columns: readonly Column<T>[];
  onOpen: (item: T) => void;
  actions: (item: T, index: number) => readonly RowAction[];
}

/** A table on a wide screen, stacked entries with their labels on a phone. */
export function ItemTable<T extends { id: number }>({ label, items, nameHead, name, note, muted, columns, onOpen, actions }: ItemTableProps<T>) {
  const copy = useCopy();
  return (
    <table className={styles.table} aria-label={label}>
      <thead>
        <tr>
          <th scope="col">{nameHead}</th>
          {columns.map(({ head }) => (
            <th key={head} scope="col">
              {head}
            </th>
          ))}
          <th scope="col">
            <span className="visually-hidden">{copy.list.actions}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={item.id} className={muted?.(item) ? styles.muted : undefined}>
            <th scope="row">
              <button type="button" className={styles.name} onClick={() => onOpen(item)}>
                {name(item)}
              </button>
              {note && <div className="quiet small">{note(item)}</div>}
            </th>
            {columns.map(({ head, cell }) => (
              <td key={head} data-label={head}>
                {cell(item)}
              </td>
            ))}
            <td className={styles.actions}>
              {actions(item, index).map(({ icon, label: actionLabel, idle = false, run }, position) => (
                <button
                  key={position}
                  type="button"
                  className="icon-button"
                  aria-label={actionLabel}
                  title={actionLabel}
                  aria-disabled={idle}
                  onClick={({ currentTarget }) => {
                    if (idle) return;
                    // A row that moves takes the focus along.
                    void Promise.resolve(run()).then(() => requestAnimationFrame(() => document.activeElement === document.body && currentTarget.isConnected && currentTarget.focus()));
                  }}
                >
                  <Icon name={icon} />
                </button>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
