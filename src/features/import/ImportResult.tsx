import { useState } from 'react';
import { useI18n } from '../../i18n/I18n';
import { ROW_PROBLEMS } from '../../ingest/buildDataset';
import { downloadText } from '../../ui/download';
import { Icon } from '../../ui/Icon';
import type { EngineClient } from '../../worker/client';
import type { ImportOutcome } from '../../worker/protocol';
import styles from './Import.module.css';

interface ResultProps {
  engine: EngineClient;
  outcome: ImportOutcome;
  kept: boolean;
  onKeep: (keep: boolean) => Promise<boolean>;
  onClose: () => void;
  onFixColumns: () => void;
}

export function ImportResult({ engine, outcome, kept, onKeep, onClose, onFixColumns }: ResultProps) {
  const { t, fmt } = useI18n();
  const words = t.import;
  const { summary, info, milliseconds } = outcome;
  const [keepFailed, setKeepFailed] = useState(false);
  const problems = ROW_PROBLEMS.filter((problem) => summary.skipped[problem] > 0);
  const notes = [
    ...(summary.cancelled > 0 ? [words.cancelledRows(summary.cancelled, fmt.number(summary.cancelled))] : []),
    ...summary.unknownStatuses.map(({ text, rows }) => words.unknownStatus(text, fmt.number(rows))),
    ...(summary.unreadableCells > 0 ? [words.unreadable(summary.unreadableCells, fmt.number(summary.unreadableCells))] : []),
  ];

  const downloadSkipped = async (): Promise<void> => {
    const csv = await engine.call('skippedRowsCsv', { rowLabel: words.rowLabel, reasonLabel: words.reasonLabel, reasons: words.reasons });
    downloadText('mizan-skipped-rows.csv', csv);
  };

  return (
    <div className={styles.result}>
      <p className="quiet">{info ? words.speed(fmt.number(summary.rows), fmt.number(Math.max(milliseconds / 1000, 0.01), 2)) : words.nothingUsedHint}</p>

      {problems.length === 0 ? (
        <p>{words.allUsed}</p>
      ) : (
        <div>
          <ul className={styles.skipped}>
            {problems.map((problem) => (
              <li key={problem}>{`${words.skipped(summary.skipped[problem], fmt.number(summary.skipped[problem]))}: ${words.reasons[problem]}`}</li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => void downloadSkipped()}>
            {words.downloadSkipped}
          </button>
        </div>
      )}
      {notes.length > 0 && (
        <ul className="quiet">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      {info && (
        <>
          <div className={styles.keep}>
            <input
              id="keep-file"
              type="checkbox"
              aria-describedby="keep-hint"
              checked={kept}
              onChange={(event) => {
                void onKeep(event.target.checked).then((done) => setKeepFailed(!done));
              }}
            />
            <div>
              <label htmlFor="keep-file">{t.source.keep}</label>
              <p id="keep-hint" className="quiet small">
                {words.keepHint}
              </p>
            </div>
          </div>
          {keepFailed && (
            <p className={styles.problem} role="alert">
              {t.source.keepFailed}
            </p>
          )}
          <p>{words.costsNext}</p>
        </>
      )}
      <div className={styles.actions}>
        {info && (
          <button type="button" className="button primary" onClick={onClose}>
            {words.see}
            <Icon name="forward" />
          </button>
        )}
        <button type="button" className={info ? 'link' : 'button primary'} onClick={onFixColumns}>
          {words.fixColumns}
        </button>
      </div>
    </div>
  );
}
