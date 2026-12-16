import styles from './BarList.module.css';

export interface BarItem {
  key: string;
  label: string;
  /** Length of the bar, 0 to 1. */
  share: number;
  tone: 'cost' | 'lost' | 'kept';
  value: string;
  note?: string;
}

interface BarListProps {
  items: readonly BarItem[];
  /** A threshold drawn across every bar. */
  reference: { share: number; label: string };
  onOpen: (key: string) => void;
}

/** Horizontal bars with the value written at the end of each, so nothing needs a pointer to be read. */
export function BarList({ items, reference, onOpen }: BarListProps) {
  const position = `${Math.min(1, reference.share) * 100}%`;
  return (
    <div className={styles.list}>
      <div className={styles.head}>
        <span className={styles.referenceLabel} style={{ insetInlineStart: position }}>
          {reference.label}
        </span>
      </div>
      <ul>
        {items.map(({ key, label, share, tone, value, note }) => (
          <li key={key} className={styles.row}>
            <button type="button" className={styles.label} onClick={() => onOpen(key)}>
              <bdi>{label}</bdi>
            </button>
            <div className={styles.track}>
              <span className={`${styles.bar} ${styles[tone]}`} style={{ inlineSize: `${Math.max(0.005, Math.min(1, share)) * 100}%` }} />
              <span className={styles.reference} style={{ insetInlineStart: position }} />
            </div>
            <span className={`${styles.value} figures`}>
              <strong>{value}</strong>
              {note && <span className="quiet">{note}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
