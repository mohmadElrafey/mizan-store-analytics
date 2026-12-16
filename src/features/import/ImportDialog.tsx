import { useEffect, useRef } from 'react';
import type { Currency } from '../../domain/assumptions';
import type { DatasetInfo } from '../../domain/coverage';
import { useI18n } from '../../i18n/I18n';
import { Dialog } from '../../ui/Dialog';
import type { EngineClient } from '../../worker/client';
import { ChooseFile } from './ChooseFile';
import { ColumnMapping } from './ColumnMapping';
import { ImportResult } from './ImportResult';
import { type ImportProblem, MAX_BYTES, useImportFlow } from './importFlow';
import styles from './Import.module.css';

interface ImportDialogProps {
  engine: EngineClient;
  currency: Currency;
  /** A file dropped on the page before the dialog opened. */
  dropped: File | null;
  kept: boolean;
  onKeep: (keep: boolean) => Promise<boolean>;
  onImported: (fileName: string, info: DatasetInfo, currency: Currency) => void;
  onClose: () => void;
}

export default function ImportDialog({ engine, currency, dropped, kept, onKeep, onImported, onClose }: ImportDialogProps) {
  const { t, fmt } = useI18n();
  const flow = useImportFlow(engine, currency, onImported);
  const { step, inspect, cancel } = flow;

  const opened = useRef<File | null>(null);
  useEffect(() => {
    if (!dropped || opened.current === dropped) return;
    opened.current = dropped;
    void inspect(dropped);
  }, [dropped, inspect]);

  const close = (): void => {
    cancel();
    onClose();
  };
  const words = t.import;
  const explain = (problem: ImportProblem, row?: number): string =>
    problem === 'tooLarge' ? words.tooLarge(fmt.fileSize(MAX_BYTES)) : problem === 'unclosedQuote' ? words.unclosedQuote(fmt.number(row ?? 0)) : words[problem];
  const title = step.name === 'map' ? words.mapTitle : step.name === 'reading' ? words.working : step.name === 'done' ? (step.outcome.info ? words.doneTitle(t.source.orders(step.outcome.info.orders, fmt.number(step.outcome.info.orders))) : words.nothingUsed) : words.title;

  return (
    <Dialog title={title} closeLabel={words.close} shape="window" onClose={close}>
      {(step.name === 'choose' || step.name === 'map') && step.problem && (
        <p className={styles.problem} role="alert">
          {explain(step.problem, step.row)}
        </p>
      )}
      {step.name === 'choose' && <ChooseFile engine={engine} onFile={(file) => void inspect(file)} />}
      {step.name === 'inspecting' && <p role="status">{words.reading}</p>}
      {step.name === 'map' && (
        <ColumnMapping
          fileName={step.file.name}
          inspection={step.inspection}
          choices={flow.choices}
          onChoices={flow.setChoices}
          onFormat={(forced) => void inspect(step.file, { encoding: step.inspection.encoding, delimiter: step.inspection.delimiter, ...forced })}
          onStart={() => void flow.read(step.file, step.inspection)}
          onBack={flow.backToFile}
        />
      )}
      {step.name === 'reading' && (
        <div className={styles.reading}>
          <progress value={step.progress} max={1} aria-label={words.working} />
          <p className="figures">{fmt.percent(step.progress)}</p>
          <button type="button" className="button" onClick={cancel}>
            {words.cancel}
          </button>
        </div>
      )}
      {step.name === 'done' && (
        <ImportResult
          engine={engine}
          outcome={step.outcome}
          kept={kept}
          onKeep={onKeep}
          onClose={onClose}
          onFixColumns={() => flow.backToColumns(step.file, step.inspection)}
        />
      )}
    </Dialog>
  );
}
