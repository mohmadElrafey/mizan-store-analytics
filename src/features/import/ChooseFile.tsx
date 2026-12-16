import { type DragEvent, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18n';
import { downloadText } from '../../ui/download';
import { Icon } from '../../ui/Icon';
import type { EngineClient } from '../../worker/client';
import styles from './Import.module.css';

export function ChooseFile({ engine, onFile }: { engine: EngineClient; onFile: (file: File) => void }) {
  const { t, locale, currency } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const download = async (template: boolean): Promise<void> => {
    const csv = await engine.call('sampleCsv', { locale, currency, template });
    downloadText(template ? 'mizan-template.csv' : 'mizan-sample-orders.csv', csv);
  };
  const drop = (event: DragEvent): void => {
    event.preventDefault();
    // The page listens for drops too; this one is already handled.
    event.stopPropagation();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <>
      {/* Dropping is an extra; the button inside does the same for everyone else. */}
      { }
      <div
        className={`${styles.drop} ${over ? styles.over : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <p className={styles.dropTitle}>{t.import.drop}</p>
        <button type="button" className="button primary" onClick={() => input.current?.click()}>
          <Icon name="file" />
          {t.import.choose}
        </button>
        <input
          ref={input}
          className="visually-hidden"
          type="file"
          tabIndex={-1}
          aria-label={t.import.choose}
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onFile(file);
          }}
        />
        <p className={`${styles.private} small`}>
          <Icon name="lock" size={16} />
          {t.source.privacy}
        </p>
      </div>
      <p className={styles.needs}>{t.import.needs}</p>
      <div className={styles.actions}>
        <button type="button" className="link" onClick={() => void download(false)}>
          {t.import.sampleFile}
        </button>
        <button type="button" className="link" onClick={() => void download(true)}>
          {t.import.template}
        </button>
      </div>
    </>
  );
}
