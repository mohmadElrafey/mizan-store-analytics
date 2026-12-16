import { COST_PARTS, type CostPart, type Split } from '../../domain/pnl';

/**
 * Geometry of the "100" figure. A band as thick as 100 of sales enters at the start edge; each cost peels
 * off its lower side in a quarter turn and runs to its own label, and what is left carries on to the end.
 *
 * Everything is worked out in two abstract axes, `along` the band and `across` it, then placed on screen
 * by a projection. Left to right, right to left and the vertical phone layout are three projections of
 * the same drawing.
 */
export interface Point {
  along: number;
  across: number;
}
export type Project = (point: Point) => readonly [x: number, y: number];

export interface Strand {
  part: CostPart;
  path: string;
  /** The share of the strand that rests on assumptions, drawn over it, or null. */
  assumedPath: string | null;
  /** Start of the outlet, where its label is aligned. */
  labelAt: number;
}

export interface FlowLayout {
  strands: Strand[];
  kept: { path: string; size: number } | null;
  /** Costs above 100 have to be paid from somewhere else: a block in front of the sales. */
  shortfall: { path: string; size: number } | null;
  /** Offset and thickness of the sales themselves. */
  sales: { from: number; size: number };
}

export interface FlowSize {
  /** Length of the band. */
  length: number;
  /** Where the outlets end, on the `across` axis. */
  outletEnd: number;
  /** Thickness of 100 of sales when the costs fit inside it. */
  thickness: number;
  firstOutlet: number;
  /** Least distance between two labels. */
  minSlot: number;
}

const GAP = 2;
const BEND = 14;
const SLOT_PADDING = 18;

const pixelsPerUnit = (split: Split, thickness: number): number =>
  thickness / Math.max(10_000, COST_PARTS.reduce((sum, part) => sum + split.parts[part], 0));

export function layoutFlow(split: Split, assumedShare: Record<CostPart, number>, size: FlowSize, project: Project): FlowLayout {
  const scale = pixelsPerUnit(split, size.thickness);
  const shortfall = Math.max(0, -split.kept) * scale;
  const kept = Math.max(0, split.kept) * scale;

  let lowerEdge = size.thickness;
  let outlet = size.firstOutlet;
  const strands = COST_PARTS.map((part): Strand => {
    const thickness = Math.max(0, split.parts[part]) * scale;
    const outer = lowerEdge - thickness;
    const inner = lowerEdge - Math.min(GAP, thickness * 0.4);
    const assumed = Math.min(1, Math.max(0, assumedShare[part]));
    const ribbon = (from: number): string => bend(from, inner, outlet, size.outletEnd, project);
    const strand: Strand = {
      part,
      path: thickness > 0 ? ribbon(outer) : '',
      assumedPath: thickness > 0 && assumed > 0 ? ribbon(inner - (inner - outer) * assumed) : null,
      labelAt: outlet,
    };
    lowerEdge = outer;
    outlet += Math.max(size.minSlot, thickness + SLOT_PADDING);
    return strand;
  });

  return {
    strands,
    kept: kept > 0 ? { path: band(0, size.length, 0, Math.max(1, kept - GAP), project), size: kept } : null,
    shortfall: shortfall > 0 ? { path: band(-12, 0, 0, shortfall, project), size: shortfall } : null,
    sales: { from: shortfall, size: size.thickness - shortfall },
  };
}

/** Where the last outlet and its label end, which is the least length the figure needs. */
export const outletsEnd = (split: Split, { thickness, firstOutlet, minSlot }: Omit<FlowSize, 'length' | 'outletEnd'>): number => {
  const scale = pixelsPerUnit(split, thickness);
  return COST_PARTS.reduce((end, part) => end + Math.max(minSlot, split.parts[part] * scale + SLOT_PADDING), firstOutlet);
};

const write = ([x, y]: readonly [number, number]): string => `${x.toFixed(2)} ${y.toFixed(2)}`;

function band(from: number, to: number, outer: number, inner: number, project: Project): string {
  const corner = (along: number, across: number): string => write(project({ along, across }));
  return `M${corner(from, outer)}L${corner(to, outer)}L${corner(to, inner)}L${corner(from, inner)}Z`;
}

/** Cubic approximation of a quarter circle. Unlike an SVG arc it survives mirroring unchanged. */
const QUARTER = 0.5523;

/**
 * A ribbon between two offsets of the band. The turn is two concentric quarter circles, so the ribbon
 * keeps its width all the way round.
 */
function bend(outer: number, inner: number, outlet: number, end: number, project: Project): string {
  const centre = { along: outlet - BEND, across: inner + BEND };
  const at = (along: number, across: number): string => write(project({ along, across }));
  const radius = centre.across - outer;
  return [
    `M${at(0, outer)}L${at(centre.along, outer)}`,
    `C${at(centre.along + QUARTER * radius, outer)} ${at(centre.along + radius, centre.across - QUARTER * radius)} ${at(centre.along + radius, centre.across)}`,
    `L${at(centre.along + radius, end)}L${at(outlet, end)}L${at(outlet, centre.across)}`,
    `C${at(outlet, centre.across - QUARTER * BEND)} ${at(centre.along + QUARTER * BEND, inner)} ${at(centre.along, inner)}`,
    `L${at(0, inner)}Z`,
  ].join('');
}
