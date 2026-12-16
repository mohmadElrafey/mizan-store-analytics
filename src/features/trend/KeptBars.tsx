import { scaleLinear } from 'd3-scale';
import type { Trend } from '../../domain/analysis';
import { useI18n } from '../../i18n/I18n';
import { Tooltip } from '../../ui/Tooltip';
import { useWidth } from '../../ui/useSize';
import { barPath, timeAxis } from './axis';
import styles from './Trend.module.css';
import { useTrendCursor } from './useTrendCursor';

const HEIGHT = 150;
const INNER = { start: 52, end: 4, top: 12, bottom: 24 };

/** Profit over time for one product: a single series, so it needs no legend. */
export function KeptBars({ trend, label }: { trend: Trend; label: string }) {
  const { t, fmt, rtl } = useI18n();
  const [measure, width] = useWidth();
  const { points, unit } = trend;
  const axis = timeAxis(points.length, { ...INNER, width }, rtl);
  const y = scaleLinear()
    .domain([Math.min(0, ...points.map(({ kept }) => kept)), Math.max(1, ...points.map(({ kept }) => kept))])
    .nice(3)
    .range([HEIGHT - INNER.bottom, INNER.top]);
  const { index, handlers } = useTrendCursor(points.length, { start: INNER.start, step: axis.step, width, rtl });
  const active = index === null ? null : points[index];

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div ref={measure} className={styles.stage} style={{ blockSize: HEIGHT }} role="application" aria-label={`${label}. ${t.trend.keys}`} tabIndex={0} {...handlers}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {y.ticks(3).map((tick) => (
            <g key={tick}>
              <line x1={rtl ? INNER.end : INNER.start} x2={width - (rtl ? INNER.start : INNER.end)} y1={y(tick)} y2={y(tick)} className={tick === 0 ? styles.zero : styles.grid} />
              <text x={rtl ? width - INNER.start + 8 : INNER.start - 8} y={y(tick)} dy="0.32em" className={styles.yTick}>
                {fmt.compact(tick)}
              </text>
            </g>
          ))}
          {points.map((point, i) => (
            <g key={point.from}>
              <path d={barPath(axis.x(i), axis.bar, y(0), y(point.kept))} className={`${point.kept < 0 ? styles.lost : styles.kept} ${i === index ? styles.current : ''}`} />
              {axis.labelled(i) && (
                <text x={axis.x(i)} y={HEIGHT - 6} className={styles.xTick}>
                  {fmt.bucketShort(point, unit)}
                </text>
              )}
            </g>
          ))}
        </svg>
      )}
      {active && index !== null && (
        <Tooltip x={axis.x(index)} y={Math.min(y(0), y(active.kept))} width={width}>
          <strong>{fmt.money(active.kept)}</strong>
          <span>{fmt.bucket(active, unit)}</span>
          <span>{`${t.trend.sales} ${fmt.money(active.sales)}`}</span>
        </Tooltip>
      )}
    </div>
  );
}
