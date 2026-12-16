import { useState } from 'react';
import { useI18n } from '../i18n/I18n';
import type { SampleContent } from '../sample/content';
import type { AdminSample } from '../server/routes';
import { Dialog } from '../ui/Dialog';
import { Segmented } from '../ui/Segmented';
import styles from './Admin.module.css';
import type { Failure } from './api';
import { Campaigns } from './Campaigns';
import { useCopy } from './copy';
import { findMistakes, type Mistake } from './edit';
import { mistakeText } from './Field';
import { FailureMessage } from './FormMessage';
import { Overview } from './Overview';
import { Products } from './Products';
import { Question } from './Question';
import { SaveBar } from './SaveBar';
import { Settings } from './Settings';
import { SignIn } from './SignIn';
import { TypedOrders } from './TypedOrders';
import { useDesk } from './useDesk';

const SECTIONS = ['products', 'campaigns', 'orders', 'settings'] as const;
type Section = (typeof SECTIONS)[number];

export function DeskView({ opened }: { opened: AdminSample }) {
  const copy = useCopy();
  const { fmt } = useI18n();
  const desk = useDesk(opened);
  const [section, setSection] = useState<Section>('products');
  const [refused, setRefused] = useState<Mistake | Failure | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restores, setRestores] = useState(0);

  const change = async (apply: (content: SampleContent) => SampleContent): Promise<void> => {
    const { fields, other } = findMistakes(apply(desk.content), []);
    const mistake = Object.values(fields)[0] ?? other;
    setRefused(mistake);
    if (!mistake) setRefused(await desk.save(apply));
  };

  return (
    <>
      <main className={styles.main}>
        <Overview desk={desk} />
        <div className={styles.tabs}>
          <Segmented legend={copy.header.sections} value={section} onChange={setSection} options={SECTIONS.map((name) => ({ value: name, label: copy.sections[name] }))} />
        </div>
        {section === 'products' && <Products desk={desk} onChange={change} />}
        {section === 'campaigns' && <Campaigns desk={desk} onChange={change} />}
        {section === 'orders' && <TypedOrders desk={desk} onChange={change} />}
        <div hidden={section !== 'settings'}>
          <Settings key={restores} desk={desk} />
        </div>
        {!desk.isOriginal && (
          <footer className={styles.foot}>
            <button type="button" className="link" onClick={() => setRestoring(true)}>
              {copy.restore.button}
            </button>
          </footer>
        )}
      </main>

      <div className={styles.messages}>
        {refused && (
          <div className={styles.refused}>
            {typeof refused === 'string' ? <FailureMessage failure={refused} desk={desk} onReloaded={() => setRefused(null)} /> : <p role="alert">{mistakeText(refused, copy, fmt)}</p>}
          </div>
        )}
        {!refused && <SaveBar desk={desk} />}
      </div>

      {restoring && (
        <Question
          title={copy.restore.title}
          confirm={copy.restore.confirm}
          desk={desk}
          onConfirm={async () => {
            const problem = await desk.restore();
            if (!problem) setRestores((count) => count + 1);
            return problem;
          }}
          onClose={() => setRestoring(false)}
        >
          {copy.restore.body}
        </Question>
      )}
      {desk.sessionEnded && (
        <Dialog title={copy.signIn.again} closeLabel={copy.form.close} shape="question" onClose={desk.renewSession}>
          <p className={styles.again}>{copy.signIn.againIntro}</p>
          <SignIn
            onSignedIn={() => {
              setRefused(null);
              desk.renewSession();
            }}
          />
        </Dialog>
      )}
    </>
  );
}
