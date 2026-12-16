import { scaleLinear, scaleSqrt } from 'd3-scale';
import { useId, useMemo, useState } from 'react';
import type { ProductResult } from '../../domain/analysis';
import { keptRate, type Pnl, salesOf } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import { Tooltip } from '../../ui/Tooltip';
import { useWidth } from '../../ui/useSize';
import { placeLabels } from './placeLabels';
import styles from './ProductScatter.module.css';

/** More circles than this hide each other; the table still lists every product. */
export const CHART_LIMIT = 300;
/** Room kept free for the words beside the average line. */
const AVERAGE_NAME = 130;
const MARGIN = { top: 22, bottom: 40, start: 46, end: 26 };

interface Dot {
  product: ProductResult;
  x: number;
  y: number;
  r: number;
}

export function ProductScatter({ products, total, onOpen }: { products: readonly ProductResult[]; total: Pnl; onOpen: (key: string) => void }) {
  const { t, fmt, rtl } = useI18n();
  const [measure, width] = useWidth();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const hintId = useId();
  const narrow = width < 560;
  const height = narrow ? 340 : 430;

  const chart = useMemo(() => {
    const shown = [...products].sort((a, b) => salesOf(b.pnl) - salesOf(a.pnl)).slice(0, CHART_LIMIT);
    const rates = shown.map((product) => keptRate(product.pnl) * 100);
    const biggest = Math.max(1, ...shown.map((product) => Math.abs(product.pnl.kept)));
    const inner = [MARGIN.start, Math.max(MARGIN.start + 1, width - MARGIN.end)];
    const x = scaleSqrt()
      .domain([0, Math.max(1, ...shown.map((product) => salesOf(product.pnl))) * 1.04])
      .range(rtl ? inner.map((value) => width - value) : inner);
    // A product that loses more than its whole sales would flatten all the others; it sits on the edge.
    const y = scaleLinear()
      .domain([Math.max(-100, Math.min(-5, ...rates) - 4), Math.min(100, Math.max(10, ...rates) + 5)])
      .range([height - MARGIN.bottom, MARGIN.top])
      .clamp(true);
    const radius = scaleSqrt().domain([0, biggest]).range([4, narrow ? 15 : 22]);
    const dots = shown.map((product, i): Dot => ({ product, x: x(salesOf(product.pnl)), y: y(rates[i] ?? 0), r: radius(Math.abs(product.pnl.kept)) }));
    return { x, y, dots };
  }, [products, width, height, narrow, rtl]);

  const { x, y, dots } = chart;
  const active = dots.find(({ product }) => product.key === activeKey) ?? null;
  const average = keptRate(total) * 100;
  const left = rtl ? MARGIN.end : MARGIN.start;
  const right = width - (rtl ? MARGIN.start : MARGIN.end);
  const averageAt = y(average);
  const zeroAt = y(0);
  const labels = useMemo(() => {
    const averageName = rtl ? { left, right: left + AVERAGE_NAME } : { left: right - AVERAGE_NAME, right };
    const keepClear = [
      { left, right, top: averageAt - 1, bottom: averageAt + 1 },
      { left, right, top: zeroAt - 1, bottom: zeroAt + 1 },
      { ...averageName, top: averageAt - 20, bottom: averageAt },
    ];
    return placeLabels(dots, { width, rtl, limit: narrow ? 5 : 11, keepClear });
  }, [dots, width, rtl, narrow, left, right, averageAt, zeroAt]);

  const nearest = (event: React.PointerEvent<SVGSVGElement>): Dot | null => {
    const box = event.currentTarget.getBoundingClientRect();
    const [px, py] = [event.clientX - box.left, event.clientY - box.top];
    let best: Dot | null = null;
    let bestDistance = 40;
    for (const dot of dots) {
      const distance = Math.hypot(dot.x - px, dot.y - py) - dot.r;
      if (distance < bestDistance) [best, bestDistance] = [dot, distance];
    }
    return best;
  };

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'Enter' && active) {
      // Otherwise the same key press goes on to click the sheet's close button, which has the focus by then.
      event.preventDefault();
      return onOpen(active.product.key);
    }
    const forward = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft');
    const back = event.key === 'ArrowUp' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    if (!forward && !back) return;
    event.preventDefault();
    const index = active ? dots.indexOf(active) : -1;
    const next = dots[Math.min(dots.length - 1, Math.max(0, index + (forward ? 1 : -1)))];
    setActiveKey(next?.product.key ?? null);
  };

  return (
    <div ref={measure} className={styles.chart} style={{ blockSize: height }}>
      {width > 0 && (
        // One tab stop with arrow keys inside: forty separate stops would stand between the reader and the table.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          role="application"
          aria-label={t.products.chartLabel}
          aria-describedby={hintId}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className={styles.stage}
          onKeyDown={onKeyDown}
          onBlur={() => setActiveKey(null)}
        >
          <svg
            width={width}
            height={height}
            aria-hidden="true"
            className={active ? styles.pointing : undefined}
            onPointerMove={(event) => setActiveKey(nearest(event)?.product.key ?? null)}
            onPointerLeave={() => setActiveKey(null)}
            onClick={() => active && onOpen(active.product.key)}
          >
            {y.ticks(6).map((tick) => (
              <g key={tick}>
                <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? styles.zero : styles.grid} />
                <text x={rtl ? width - MARGIN.start + 8 : MARGIN.start - 8} y={y(tick)} dy="0.32em" className={`${styles.tick} ${styles.yTick}`}>
                  {fmt.number(tick)}
                </text>
              </g>
            ))}
            {x.ticks(narrow ? 4 : 7).filter((tick) => tick > 0).map((tick) => (
              <text key={tick} x={x(tick)} y={height - MARGIN.bottom + 18} className={`${styles.tick} ${styles.xTick}`}>
                {fmt.compact(tick)}
              </text>
            ))}
            <line x1={left} x2={right} y1={averageAt} y2={averageAt} className={styles.average} />
            <text x={rtl ? left : right} y={averageAt - 6} className={styles.averageLabel}>
              {t.products.storeAverage(fmt.rate(keptRate(total)))}
            </text>
            {[...dots].sort((a, b) => b.r - a.r).map(({ product, x: cx, y: cy, r }) => (
              <circle
                key={product.key}
                cx={cx}
                cy={cy}
                r={r}
                className={`${product.pnl.kept < 0 ? styles.loses : styles.makes} ${product.key === activeKey ? styles.active : ''}`}
              />
            ))}
            {labels.map(({ key, text, x: lx, y: ly, side }) => (
              <text key={key} x={lx} y={ly} dy="0.32em" className={`${styles.label} ${side === 'end' ? styles.labelBefore : ''}`}>
                {text}
              </text>
            ))}
          </svg>
          {active && (
            <Tooltip x={active.x} y={active.y - active.r} width={width}>
              <strong>
                <bdi>{active.product.name}</bdi>
              </strong>
              <span>{`${t.products.columns.sales} ${fmt.money(salesOf(active.product.pnl))}`}</span>
              <span>{`${t.products.columns.kept} ${fmt.money(active.product.pnl.kept)}`}</span>
              <span>{`${t.products.columns.rate} ${fmt.rate(keptRate(active.product.pnl))}`}</span>
            </Tooltip>
          )}
        </div>
      )}
      <p id={hintId} className="visually-hidden">
        {t.products.chartKeys}
      </p>
    </div>
  );
}
