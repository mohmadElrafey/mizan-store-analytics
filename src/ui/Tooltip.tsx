import type { ReactNode } from 'react';
import styles from './Tooltip.module.css';

const WIDTH = 210;

/** Placed in plain pixels over a chart of the given width, above the point and never outside the chart. */
export function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(0, x - WIDTH / 2), Math.max(0, width - WIDTH));
  return (
    <div className={styles.tooltip} style={{ left, top: y, width: WIDTH }} role="status">
      {children}
    </div>
  );
}
