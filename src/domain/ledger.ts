import { allocateInto } from './allocate';
import type { Assumptions } from './assumptions';
import { monthOf, monthRange, rangeLength } from './calendar';
import { at, type Dataset } from './dataset';
import { COST_PARTS, type CostPart, type Pnl } from './pnl';

/**
 * One profit-and-loss row per order line. Every order-level or store-level cost is pushed down to the
 * lines here, once, so any later grouping (product, week, discount code) is a plain sum and reconciles.
 */
export interface Ledger {
  goods: Float64Array;
  delivery: Float64Array;
  refunds: Float64Array;
  parts: Record<CostPart, Float64Array>;
  assumed: Record<CostPart, Float64Array>;
  kept: Float64Array;
}

const columns = (length: number): Record<CostPart, Float64Array> => ({
  discounts: new Float64Array(length),
  returns: new Float64Array(length),
  productCost: new Float64Array(length),
  shipping: new Float64Array(length),
  fees: new Float64Array(length),
  ads: new Float64Array(length),
});

const add = (column: Float64Array, index: number, amount: number): void => {
  column[index] = at(column, index) + amount;
};

export function buildLedger(dataset: Dataset, assumptions: Assumptions): Ledger {
  const { lines } = dataset;
  const count = lines.order.length;
  const ledger: Ledger = {
    goods: Float64Array.from(lines.listValue),
    delivery: new Float64Array(count),
    refunds: new Float64Array(count),
    parts: columns(count),
    assumed: columns(count),
    kept: new Float64Array(count),
  };

  for (let start = 0; start < count; ) {
    const order = at(lines.order, start);
    let end = start + 1;
    while (end < count && at(lines.order, end) === order) end++;
    postOrder(dataset, assumptions, ledger, order, start, end);
    start = end;
  }
  postAds(dataset, assumptions, ledger);

  for (let i = 0; i < count; i++) {
    let kept = at(ledger.goods, i) + at(ledger.delivery, i);
    for (const part of COST_PARTS) kept -= at(ledger.parts[part], i);
    ledger.kept[i] = kept;
  }
  return ledger;
}

function postOrder(
  { orders, lines }: Dataset,
  assumptions: Assumptions,
  ledger: Ledger,
  order: number,
  start: number,
  end: number,
): void {
  const { parts, assumed } = ledger;
  const size = end - start;
  const spread = (
    total: number,
    weight: (line: number) => number,
    post: (line: number, share: number) => void,
  ): void => {
    if (total === 0) return;
    allocateInto(total, size, (i) => weight(start + i), (i, share) => post(start + i, share));
  };
  const quantity = (line: number): number => at(lines.quantity, line);

  // Discounts: those on the line stay there, those on the order follow the value of each line.
  let beforeOrderDiscount = 0;
  for (let i = start; i < end; i++) {
    const own = Math.min(at(lines.discount, i), at(lines.listValue, i));
    parts.discounts[i] = own;
    beforeOrderDiscount += at(lines.listValue, i) - own;
  }
  const remaining = (line: number): number => at(lines.listValue, line) - at(parts.discounts, line);
  spread(Math.min(at(orders.discount, order), beforeOrderDiscount), remaining, (line, share) =>
    add(parts.discounts, line, share),
  );

  // Delivery paid by the customer, and what the courier charged, follow the number of pieces.
  spread(at(orders.shippingCharged, order), quantity, (line, share) => add(ledger.delivery, line, share));
  const fileShipping = at(orders.shippingCost, order);
  const shippingAssumed = assumptions.overrideShipping || Number.isNaN(fileShipping);
  spread(shippingAssumed ? Math.round(assumptions.shippingPerOrder) : fileShipping, quantity, (line, share) => {
    add(parts.shipping, line, share);
    if (shippingAssumed) add(assumed.shipping, line, share);
  });

  // Fees are charged on the money collected, and are not given back when the order is returned.
  let collected = at(orders.shippingCharged, order);
  let returnedPieces = 0;
  for (let i = start; i < end; i++) {
    collected += remaining(i);
    returnedPieces += at(lines.returned, i);
  }
  const fileFee = at(orders.fee, order);
  const feeAssumed = assumptions.overrideFee || Number.isNaN(fileFee);
  spread(
    feeAssumed ? Math.round((collected * assumptions.feePercent) / 100) : fileFee,
    (line) => remaining(line) + at(ledger.delivery, line),
    (line, share) => {
      add(parts.fees, line, share);
      if (feeAssumed) add(assumed.fees, line, share);
    },
  );

  for (let i = start; i < end; i++) {
    const pieces = quantity(i);
    const returned = at(lines.returned, i);
    const fileCost = at(lines.unitCost, i);
    const costAssumed = assumptions.overrideCost || Number.isNaN(fileCost);
    const unitCost = costAssumed
      ? (at(lines.listValue, i) / pieces) * (assumptions.productCostPercent / 100)
      : fileCost;

    const soldCost = Math.round(unitCost * (pieces - returned));
    parts.productCost[i] = soldCost;
    if (costAssumed) assumed.productCost[i] = soldCost;

    if (returned > 0) {
      const refund = Math.round((remaining(i) * returned) / pieces);
      const writtenOff = Math.round(unitCost * returned * (1 - assumptions.resellablePercent / 100));
      add(ledger.refunds, i, refund);
      add(parts.returns, i, refund + writtenOff);
      add(assumed.returns, i, writtenOff);
    }
  }

  if (returnedPieces > 0) {
    spread(
      Math.round(assumptions.returnHandling),
      (line) => at(lines.returned, line),
      (line, share) => {
        add(parts.returns, line, share);
        add(assumed.returns, line, share);
      },
    );
  } else {
    spread(Math.min(at(orders.partialRefund, order), collected - at(orders.shippingCharged, order)), remaining, (line, share) => {
      add(ledger.refunds, line, share);
      add(parts.returns, line, share);
    });
  }
}

/**
 * Ad spend belongs to a month, not to an order. Each month's spend (pro rata for a month the file only
 * partly covers) is shared over that month's lines by list value. A month without orders passes its
 * spend on to the next one, so nothing disappears.
 */
function postAds({ orders, lines, range }: Dataset, assumptions: Assumptions, ledger: Ledger): void {
  if (assumptions.adsPerMonth <= 0 || lines.order.length === 0) return;

  const linesByMonth = new Map<number, number[]>();
  for (let i = 0; i < lines.order.length; i++) {
    const month = monthOf(at(orders.day, at(lines.order, i)));
    const bucket = linesByMonth.get(month);
    if (bucket) bucket.push(i);
    else linesByMonth.set(month, [i]);
  }

  let carried = 0;
  for (let month = monthOf(range.from); month <= monthOf(range.to); month++) {
    carried += adSpendInMonth(month, range, assumptions.adsPerMonth);
    const members = linesByMonth.get(month);
    if (!members) continue;
    allocateInto(
      carried,
      members.length,
      (i) => at(lines.listValue, members[i] ?? 0),
      (i, share) => {
        const line = members[i] ?? 0;
        ledger.parts.ads[line] = share;
        ledger.assumed.ads[line] = share;
      },
    );
    carried = 0;
  }
}

export function adSpendInMonth(month: number, covered: { from: number; to: number }, perMonth: number): number {
  const whole = monthRange(month);
  const days = Math.min(whole.to, covered.to) - Math.max(whole.from, covered.from) + 1;
  return Math.round((perMonth * Math.max(0, days)) / rangeLength(whole));
}

export function addLine(target: Pnl, ledger: Ledger, line: number): void {
  target.goods += at(ledger.goods, line);
  target.delivery += at(ledger.delivery, line);
  target.refunds += at(ledger.refunds, line);
  target.kept += at(ledger.kept, line);
  for (const part of COST_PARTS) {
    target.parts[part] += at(ledger.parts[part], line);
    target.assumed[part] += at(ledger.assumed[part], line);
  }
}
