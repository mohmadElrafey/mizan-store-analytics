import { useState } from 'react';
import type { Analysis } from '../../domain/analysis';
import { perHundred, salesOf } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import styles from './Answer.module.css';
import { HundredFigure, type Pick } from './HundredFigure';
import { PartExplanation } from './PartExplanation';

export function Answer({ analysis, onOpenProduct }: { analysis: Analysis; onOpenProduct: (key: string) => void }) {
  const { t, fmt, currency } = useI18n();
  const [selected, setSelected] = useState<Pick>('kept');
  const { pnl } = analysis.current;
  const { kept } = perHundred(pnl);
  const loss = kept < 0;
  const [before, figure, after] = (loss ? t.answer.titleLoss : t.answer.title)(t.answer.hundred[currency], fmt.hundredths(Math.abs(kept)));
  const sales = fmt.money(salesOf(pnl));

  return (
    <section id="answer" aria-labelledby="answer-title">
      <h1 id="answer-title" className={styles.title}>
        {before}
        <span className={loss ? styles.lost : styles.kept}>{figure}</span>
        {after}
      </h1>
      <p className={styles.summary}>
        {loss ? t.answer.totalsLoss(sales, fmt.money(-pnl.kept)) : t.answer.totals(sales, fmt.money(pnl.kept))}{' '}
        <span className="quiet">
          {analysis.previous ? t.answer.better(fmt.hundredths(perHundred(analysis.previous.pnl).kept)) : t.answer.noPrevious}
        </span>
      </p>
      <HundredFigure pnl={pnl} selected={selected} onSelect={setSelected} />
      <PartExplanation part={selected} analysis={analysis} onOpenProduct={onOpenProduct} />
    </section>
  );
}
