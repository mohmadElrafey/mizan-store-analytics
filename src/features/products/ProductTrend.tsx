import { useEffect, useState } from 'react';
import type { Trend } from '../../domain/analysis';
import type { Assumptions } from '../../domain/assumptions';
import type { PeriodId } from '../../domain/period';
import { useI18n } from '../../i18n/I18n';
import type { EngineClient } from '../../worker/client';
import { KeptBars } from '../trend/KeptBars';
import detail from './ProductDetail.module.css';

interface ProductTrendProps {
  productKey: string;
  period: PeriodId;
  assumptions: Assumptions;
  engine: EngineClient;
}

export function ProductTrend({ productKey, period, assumptions, engine }: ProductTrendProps) {
  const { t } = useI18n();
  const [trend, setTrend] = useState<Trend | 'failed' | null>(null);

  useEffect(() => {
    let current = true;
    engine
      .call('productTrend', { key: productKey, period, assumptions })
      .then((result) => current && setTrend(result))
      .catch(() => current && setTrend('failed'));
    return () => {
      current = false;
    };
  }, [engine, productKey, period, assumptions]);

  return (
    <section className={detail.block}>
      <h3>{t.detail.trendTitle}</h3>
      {trend === 'failed' ? <p>{t.detail.trendFailed}</p> : trend && <KeptBars trend={trend} label={t.detail.trendTitle} />}
    </section>
  );
}
