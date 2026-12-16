import { type CSSProperties, useState } from 'react';
import { COST_PARTS, type CostPart, type Pnl, perHundred, type Split, zeroParts } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import { useWidth } from '../../ui/useSize';
import { useTween } from '../../ui/useTween';
import { type FlowSize, layoutFlow, outletsEnd, type Project } from './flowGeometry';
import styles from './HundredFigure.module.css';

export type Pick = CostPart | 'kept';

interface HundredFigureProps {
  pnl: Pnl;
  selected: Pick;
  onSelect: (part: Pick) => void;
}

/** The first drawing starts with the whole 100 in hand and lets the costs take their share of it. */
const UNTOUCHED = [...COST_PARTS.map(() => 0), 10_000];
const TICKS = Array.from({ length: 11 }, (_, i) => i / 10);

export function HundredFigure({ pnl, selected, onSelect }: HundredFigureProps) {
  const { t, fmt, rtl, currency } = useI18n();
  const [measure, width] = useWidth();
  const [hovered, setHovered] = useState<Pick | null>(null);

  const exact = perHundred(pnl);
  const tweened = useTween([...COST_PARTS.map((part) => exact.parts[part]), exact.kept], 650, UNTOUCHED);
  const shown = toSplit(tweened);

  const vertical = width < 640;
  const top = topSpace(vertical);
  const size = flowSize(width, vertical, shown);
  const project: Project = vertical
    ? ({ along, across }) => [rtl ? width - across - START : across + START, along + top]
    : ({ along, across }) => [rtl ? width - along - START : along + START, across + top];
  const layout = layoutFlow(shown, assumedShares(pnl), size, project);
  const height = top + (vertical ? size.length + 8 : size.outletEnd + 64);

  const active = hovered ?? selected;
  const emphasis = (part: Pick): string => (active === 'kept' || active === part ? '' : (styles.dimmed ?? ''));
  const pointer = (part: Pick) => ({
    onPointerEnter: () => setHovered(part),
    onPointerLeave: () => setHovered(null),
    onClick: () => onSelect(part),
  });
  const place = (along: number, across: number): CSSProperties =>
    vertical
      ? { insetBlockStart: along + top, insetInlineStart: across + START }
      : { insetBlockStart: across + top, insetInlineStart: along + START };
  const loss = exact.kept < 0;

  return (
    <div ref={measure} className={styles.figure} style={{ blockSize: width > 0 ? height : undefined }} role="group" aria-label={t.answer.figureLabel}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true">
            <defs>
              <pattern id="assumed" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={`rotate(${rtl ? -45 : 45})`}>
                <rect width="2" height="6" className={styles.hatch} />
              </pattern>
            </defs>
            {TICKS.map((share) => {
              const across = layout.sales.from + layout.sales.size * share;
              const [x1, y1] = project({ along: -6, across });
              const [x2, y2] = project({ along: share % 0.5 === 0 ? -16 : -11, across });
              return <line key={share} x1={x1} y1={y1} x2={x2} y2={y2} className={styles.tick} />;
            })}
            {layout.shortfall && <path d={layout.shortfall.path} className={styles.lost} />}
            {layout.strands.map(({ part, path, assumedPath }) => (
              <g key={part} className={`${styles.strand} ${emphasis(part)}`} {...pointer(part)}>
                <path d={path} className={part === 'returns' ? styles.lost : styles.cost} />
                {assumedPath && <path d={assumedPath} fill="url(#assumed)" />}
              </g>
            ))}
            {layout.kept && (
              <g className={styles.strand} {...pointer('kept')}>
                <path d={layout.kept.path} className={styles.kept} />
              </g>
            )}
          </svg>

          <span className={styles.source} style={place(vertical ? -top : 0, vertical ? 0 : -top)}>
            {t.answer.hundred[currency]}
          </span>
          {layout.strands.map(({ part, labelAt }, index) => (
            <button
              key={part}
              type="button"
              className={`${styles.label} ${vertical ? styles.row : ''} ${emphasis(part)}`}
              style={vertical ? place(labelAt - 4, size.outletEnd + 8) : place(labelAt, size.outletEnd + 4)}
              aria-pressed={selected === part}
              {...pointer(part)}
            >
              <span className={styles.name}>{t.parts[part]}</span>
              <span className={`${styles.amount} figures`}>{fmt.hundredths(tweened[index] ?? 0)}</span>
            </button>
          ))}
          <button
            type="button"
            className={`${styles.label} ${styles.result} ${vertical ? styles.resultBelow : ''} ${loss ? styles.resultLoss : ''}`}
            style={resultPlace(vertical, size, layout.kept?.size ?? 0)}
            aria-pressed={selected === 'kept'}
            {...pointer('kept')}
          >
            <span className={styles.name}>{loss ? t.parts.lost : t.parts.kept}</span>
            <span className={styles.total}>{fmt.hundredths(Math.abs(shown.kept))}</span>
          </button>
        </>
      )}
    </div>
  );
}

/** Room for the scale at the start edge and for the name of the 100 above the band. */
const START = 18;
const WIDE_BAND = 176;
const topSpace = (vertical: boolean): number => (vertical ? 46 : 30);

function flowSize(width: number, vertical: boolean, split: Split): FlowSize {
  if (vertical) {
    const thickness = Math.min(132, width * 0.34);
    const size = { thickness, firstOutlet: 34, minSlot: 56 };
    return { ...size, outletEnd: thickness + 30, length: outletsEnd(split, size) + 78 };
  }
  const room = width - START;
  const size = { thickness: WIDE_BAND, firstOutlet: 44, minSlot: Math.max(84, (room - 220) / 6) };
  return { ...size, outletEnd: WIDE_BAND + 46, length: room };
}

function resultPlace(vertical: boolean, size: FlowSize, keptSize: number): CSSProperties {
  return vertical
    ? { insetBlockEnd: 0, insetInlineStart: START + Math.max(keptSize, 6) + 12 }
    : { insetBlockStart: topSpace(false) + keptSize + 10, insetInlineEnd: 0, maxInlineSize: size.length };
}

function toSplit(values: readonly number[]): Split {
  const parts = zeroParts();
  COST_PARTS.forEach((part, index) => {
    parts[part] = values[index] ?? 0;
  });
  return { parts, kept: values[COST_PARTS.length] ?? 0 };
}

function assumedShares(pnl: Pnl): Record<CostPart, number> {
  const shares = zeroParts();
  for (const part of COST_PARTS) shares[part] = pnl.parts[part] > 0 ? pnl.assumed[part] / pnl.parts[part] : 0;
  return shares;
}
