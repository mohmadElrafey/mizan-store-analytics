import type { ProductResult } from '../../domain/analysis';
import type { Assumptions } from '../../domain/assumptions';
import { DAYS_PER_MONTH, rangeLength, type DayRange } from '../../domain/calendar';
import type { PeriodId } from '../../domain/period';
import { salesOf } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import { Dialog } from '../../ui/Dialog';
import type { EngineClient } from '../../worker/client';
import styles from './ProductDetail.module.css';
import { ProductTrend } from './ProductTrend';
import { UnitBreakdown } from './UnitBreakdown';
import { WhatIf } from './WhatIf';

interface DetailProps {
  product: ProductResult;
  range: DayRange;
  period: PeriodId;
  assumptions: Assumptions;
  engine: EngineClient;
  onClose: () => void;
}

export function ProductDetail({ product, range, period, assumptions, engine, onClose }: DetailProps) {
  const { t, fmt } = useI18n();
  const { pnl, units, stock } = product;
  const perUnit = Math.round(pnl.kept / units);
  const days = stock?.coverDays;

  return (
    <Dialog title={product.name} closeLabel={t.detail.close} shape="sheet" onClose={onClose}>
      <p className={`${styles.finding} ${perUnit < 0 ? 'negative' : ''}`}>
        {perUnit < 0 ? t.detail.loses(fmt.money(-perUnit)) : t.detail.earns(fmt.money(perUnit))}
      </p>
      <p className="quiet">
        {t.detail.summary(t.detail.pieces(units, fmt.number(units, 1)), fmt.money(salesOf(pnl)), fmt.money(pnl.kept))}
        {days !== undefined && days !== null && ` ${t.products.columns.cover}: ${t.stock.days(Math.floor(days), fmt.number(Math.floor(days)))}.`}
      </p>
      <UnitBreakdown product={product} />
      <WhatIf key={product.key} pnl={pnl} units={units} perMonth={DAYS_PER_MONTH / rangeLength(range)} />
      <ProductTrend productKey={product.key} period={period} assumptions={assumptions} engine={engine} />
    </Dialog>
  );
}
