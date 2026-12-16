import { scaleLinear } from 'd3-scale';
import { area, line } from 'd3-shape';
import type { Trend, TrendPoint } from '../../domain/analysis';
import { useI18n } from '../../i18n/I18n';
import { Tooltip } from '../../ui/Tooltip';
import { useWidth } from '../../ui/useSize';
import { barPath, timeAxis } from './axis';
import styles from './Trend.module.css';
import { useTrendCursor } from './useTrendCursor';

const INNER = { start: 54, end: 8 };
const SALES = { top: 26, bottom: 196 };
const KEPT = { top: 244, bottom: 372 };
const HEIGHT = 402;

/**
 * Sales and profit differ by a factor of six or more. Sharing one scale would flatten profit, and two
 * scales on one plot would invent a relation, so each has its own panel over the same dates.
 */
export function TrendChart({ trend }: { trend: Trend }) {
  const { t, fmt, rtl } = useI18n();
  const [measure, width] = useWidth();
  const { points, previous, unit } = trend;
  const everyPoint = [...points, ...(previous ?? [])];
  const axis = timeAxis(points.length, { ...INNER, width }, rtl);
  const sales = scaleLinear().domain([0, Math.max(1, ...everyPoint.map((point) => point.sales))]).nice(4).range([SALES.bottom, SALES.top]);
  const kept = scaleLinear()
    .domain([Math.min(0, ...everyPoint.map((point) => point.kept)), Math.max(1, ...everyPoint.map((point) => point.kept))])
    .nice(3)
    .range([KEPT.bottom, KEPT.top]);
  const { index, handlers } = useTrendCursor(points.length, { start: INNER.start, step: axis.step, width, rtl });
  const active = index === null ? null : points[index];
  const before = index === null ? null : previous?.[index];

  const salesLine = line<TrendPoint>((_, i) => axis.x(i), (point) => sales(point.sales));
  const salesArea = area<TrendPoint>((_, i) => axis.x(i), sales(0), (point) => sales(point.sales));
  const left = rtl ? INNER.end : INNER.start;
  const right = width - (rtl ? INNER.start : INNER.end);
  const tickX = rtl ? width - INNER.start + 8 : INNER.start - 8;
  const startX = rtl ? width : 0;

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div ref={measure} className={styles.stage} style={{ blockSize: HEIGHT }} role="application" aria-label={`${t.trend.sales}, ${t.trend.kept}. ${t.trend.keys}`} tabIndex={0} {...handlers}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          <text x={startX} y={SALES.top - 14} className={styles.panelName}>{`${t.trend.sales} ${t.trend.units[unit]}`}</text>
          <text x={startX} y={KEPT.top - 14} className={styles.panelName}>{`${t.trend.kept} ${t.trend.units[unit]}`}</text>
          {sales.ticks(4).map((tick) => (
            <g key={`sales ${tick}`}>
              <line x1={left} x2={right} y1={sales(tick)} y2={sales(tick)} className={tick === 0 ? styles.zero : styles.grid} />
              <text x={tickX} y={sales(tick)} dy="0.32em" className={styles.yTick}>
                {fmt.compact(tick)}
              </text>
            </g>
          ))}
          {kept.ticks(3).map((tick) => (
            <g key={`kept ${tick}`}>
              <line x1={left} x2={right} y1={kept(tick)} y2={kept(tick)} className={tick === 0 ? styles.zero : styles.grid} />
              <text x={tickX} y={kept(tick)} dy="0.32em" className={styles.yTick}>
                {fmt.compact(tick)}
              </text>
            </g>
          ))}

          {index !== null && <line x1={axis.x(index)} x2={axis.x(index)} y1={SALES.top} y2={KEPT.bottom} className={styles.crosshair} />}

          <path d={salesArea(points) ?? ''} className={styles.salesArea} />
          {previous && <path d={salesLine(previous) ?? ''} className={styles.previousLine} />}
          <path d={salesLine(points) ?? ''} className={styles.salesLine} />
          {active && index !== null && <circle cx={axis.x(index)} cy={sales(active.sales)} r={5} className={styles.dot} />}

          {points.map((point, i) => {
            const past = previous?.[i];
            return (
              <g key={point.from}>
                <path d={barPath(axis.x(i), axis.bar, kept(0), kept(point.kept))} className={`${point.kept < 0 ? styles.lost : styles.kept} ${i === index ? styles.current : ''}`} />
                {past && <line x1={axis.x(i) - axis.bar / 2 - 3} x2={axis.x(i) + axis.bar / 2 + 3} y1={kept(past.kept)} y2={kept(past.kept)} className={styles.previousMark} />}
                {axis.labelled(i) && (
                  <text x={axis.x(i)} y={HEIGHT - 8} className={styles.xTick}>
                    {fmt.bucketShort(point, unit)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {active && index !== null && (
        <Tooltip x={axis.x(index)} y={sales(active.sales)} width={width}>
          <strong>{fmt.bucket(active, unit)}</strong>
          {active.partial && unit === 'month' && <span>{t.trend.partial}</span>}
          <span>{`${t.trend.sales} ${fmt.money(active.sales)}`}</span>
          <span>{`${t.trend.kept} ${fmt.money(active.kept)}`}</span>
          <span>{`${t.trend.orders} ${fmt.number(active.orders)}`}</span>
          {before && <span className="quiet">{`${t.trend.before}: ${fmt.money(before.sales)} / ${fmt.money(before.kept)}`}</span>}
        </Tooltip>
      )}
    </div>
  );
}
