import type { Analysis } from '../../domain/analysis';
import type { Assumptions } from '../../domain/assumptions';
import { type DatasetInfo, originOf } from '../../domain/coverage';
import { COST_PARTS, perHundred, salesOf } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import { describeDecision, productNames, signedStake } from '../decisions/Decisions';
import styles from './PrintReport.module.css';

interface ReportProps {
  analysis: Analysis;
  assumptions: Assumptions;
  info: DatasetInfo;
  fileName: string | null;
}

/** One page for the wall or the accountant. It is in the document at all times and shown only on paper. */
export function PrintReport({ analysis, assumptions, info, fileName }: ReportProps) {
  const i18n = useI18n();
  const { t, fmt, currency } = i18n;
  const { pnl, range, orders } = analysis.current;
  const split = perHundred(pnl);
  const loss = split.kept < 0;
  const nameOf = productNames(analysis);
  const byKept = [...analysis.products].sort((a, b) => b.pnl.kept - a.pnl.kept);
  const halves = [
    { title: t.report.winners, products: byKept.slice(0, 5) },
    { title: t.report.losers, products: byKept.slice(5).slice(-5).reverse() },
  ];
  const rows = [
    ...COST_PARTS.map((part) => ({ id: part, label: t.parts[part], share: split.parts[part], amount: pnl.parts[part], tone: part === 'returns' ? styles.lost : styles.cost })),
    { id: 'kept', label: loss ? t.parts.lost : t.parts.kept, share: split.kept, amount: pnl.kept, tone: loss ? styles.lost : styles.kept },
  ];

  return (
    <article className={`${styles.report} print-only`}>
      <header className={styles.header}>
        <h1>{(loss ? t.answer.titleLoss : t.answer.title)(t.answer.hundred[currency], fmt.hundredths(Math.abs(split.kept))).join('')}</h1>
        <p>
          <bdi>{fileName ?? t.report.sampleNote}</bdi> · {fmt.range(range)} · {t.source.orders(orders, fmt.number(orders))} · {t.trend.sales} {fmt.money(salesOf(pnl))}
        </p>
      </header>

      <table className={styles.split}>
        <thead>
          <tr>
            <th scope="col">{t.answer.figureLabel}</th>
            <td />
            <th scope="col">{t.report.ofSales}</th>
            <th scope="col">{t.report.amount}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, label, share, amount, tone }) => (
            <tr key={id}>
              <th scope="row">{label}</th>
              <td className={styles.track}>
                <span className={tone} style={{ inlineSize: `${Math.min(100, Math.abs(share) / 100)}%` }} />
              </td>
              <td className="figures">{fmt.hundredths(share)}</td>
              <td className="figures">{fmt.money(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section>
        <h2>{t.decisions.title}</h2>
        <ol className={styles.decisions}>
          {analysis.decisions.map((decision, index) => {
            const { title, why, horizon } = describeDecision(decision, nameOf, i18n);
            return (
              <li key={index}>
                <div>
                  <strong>{title}</strong>
                  <p>{why}</p>
                </div>
                <span className="figures">
                  <strong>{fmt.moneyChange(signedStake(decision))}</strong> {horizon}
                </span>
              </li>
            );
          })}
        </ol>
        {analysis.decisions.length === 0 && <p>{t.decisions.none}</p>}
      </section>

      <div className={styles.columns}>
        {halves.map(({ title, products }) => (
          <section key={title}>
            <h2>{title}</h2>
            <table>
              <tbody>
                {products.map((product) => (
                  <tr key={product.key}>
                    <th scope="row">
                      <bdi>{product.name}</bdi>
                    </th>
                    <td className="figures">{fmt.money(product.pnl.kept)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        <section>
          <h2>{t.report.assumed}</h2>
          <table>
            <tbody>
              {(
                [
                  ['productCostPercent', `${fmt.number(assumptions.productCostPercent)}${t.assumptions.units.productCostPercent}`],
                  ['shippingPerOrder', fmt.money(assumptions.shippingPerOrder)],
                  ['feePercent', `${fmt.number(assumptions.feePercent, 2)}%`],
                  ['returnHandling', fmt.money(assumptions.returnHandling)],
                  ['resellablePercent', `${fmt.number(assumptions.resellablePercent)}%`],
                  ['adsPerMonth', fmt.money(assumptions.adsPerMonth)],
                ] as const
              ).map(([key, value]) => {
                const origin = originOf(key, info, assumptions);
                return (
                  <tr key={key}>
                    <th scope="row">
                      {t.assumptions.names[key]}
                      {origin.from === 'both' && <small>{t.assumptions.fromFileFor(fmt.number(origin.coverage.known), fmt.number(origin.coverage.total))}</small>}
                    </th>
                    <td className="figures">{origin.from === 'file' ? t.assumptions.fromFile : value}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </article>
  );
}
