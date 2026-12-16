import { useState } from 'react';
import { type Analysis, changeOf, keptChange, salesChange } from '../../domain/analysis';
import { salesOf } from '../../domain/pnl';
import { type I18n, useI18n } from '../../i18n/I18n';
import { Section } from '../shell/Section';
import styles from './Trend.module.css';
import { TrendChart } from './TrendChart';

/** A change in profit has no meaningful percentage when the period before ended in a loss. */
function headline(analysis: Analysis, { t, fmt }: I18n): string {
  const sales = salesChange(analysis);
  const kept = keptChange(analysis);
  if (sales !== null && kept !== null) {
    const words = t.trend.title;
    const choose = sales >= 0 ? (kept >= 0 ? words.upUp : words.upDown) : kept >= 0 ? words.downUp : words.downDown;
    return choose(fmt.percent(Math.abs(sales)), fmt.percent(Math.abs(kept)));
  }
  const { points, unit } = analysis.trend;
  const best = points.reduce((a, b) => (b.kept > a.kept ? b : a));
  return t.trend.best(fmt.bucket(best, unit), fmt.money(best.kept));
}

export function TrendSection({ analysis }: { analysis: Analysis }) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const [showTable, setShowTable] = useState(false);
  const { trend, previous } = analysis;

  return (
    <Section id="trend" title={headline(analysis, i18n)} intro={previous ? t.trend.versus(fmt.range(previous.range)) : t.answer.noPrevious}>
      {previous && (
        <ul className={styles.legend}>
          <li className={styles.keySales}>{t.trend.sales}</li>
          <li className={styles.keyKept}>{t.trend.kept}</li>
          <li className={styles.keyBefore}>{t.trend.before}</li>
        </ul>
      )}
      <TrendChart trend={trend} />
      <button type="button" className="link small" aria-expanded={showTable} onClick={() => setShowTable(!showTable)}>
        {showTable ? t.trend.hideTable : t.trend.showTable}
      </button>
      {showTable && <TrendTable analysis={analysis} />}
    </Section>
  );
}

function TrendTable({ analysis }: { analysis: Analysis }) {
  const { t, fmt } = useI18n();
  const { trend, current, previous } = analysis;
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t.trend.when}</th>
            <th scope="col">{t.trend.orders}</th>
            <th scope="col">{t.trend.sales}</th>
            <th scope="col">{t.trend.kept}</th>
          </tr>
        </thead>
        <tbody>
          {trend.points.map((point) => (
            <tr key={point.from}>
              <th scope="row">{fmt.bucket(point, trend.unit)}</th>
              <td className="figures">{fmt.number(point.orders)}</td>
              <td className="figures">{fmt.money(point.sales)}</td>
              <td className={`figures ${point.kept < 0 ? 'negative' : ''}`}>{fmt.money(point.kept)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {[current, ...(previous ? [previous] : [])].map((group, index) => (
            <tr key={group.range.from}>
              <th scope="row">{fmt.range(group.range)}</th>
              <td className="figures">{fmt.number(group.orders)}</td>
              <td className="figures">{withChange(salesOf(group.pnl), index === 0 && previous ? changeOf(salesOf(group.pnl), salesOf(previous.pnl)) : null)}</td>
              <td className="figures">{withChange(group.pnl.kept, index === 0 && previous ? changeOf(group.pnl.kept, previous.pnl.kept) : null)}</td>
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  );

  function withChange(amount: number, change: number | null): string {
    return change === null ? fmt.money(amount) : `${fmt.money(amount)} (${fmt.percentChange(change)})`;
  }
}
