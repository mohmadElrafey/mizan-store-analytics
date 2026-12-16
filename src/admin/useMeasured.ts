import { useEffect, useState } from 'react';
import { sampleAssumptions } from '../domain/assumptions';
import type { DatasetInfo } from '../domain/coverage';
import { perHundred } from '../domain/pnl';
import type { SampleContent } from '../sample/content';
import { EngineClient } from '../worker/client';

export interface Measured {
  info: DatasetInfo;
  /** What stays of every 100 over the last three months, in hundredths. */
  kept: number;
}

let engine: EngineClient | null = null;
let queue: Promise<unknown> = Promise.resolve();
const known = new WeakMap<SampleContent, Promise<Measured>>();

/** Runs a store through the same worker as the site, so both always show the same figures. */
function measure(content: SampleContent): Promise<Measured> {
  const run = async (): Promise<Measured> => {
    engine ??= new EngineClient();
    const info = await engine.call('loadSample', { locale: 'en', currency: 'EGP', content });
    if (!info) throw new Error('Another store was opened meanwhile');
    const { current } = await engine.call('analyse', { assumptions: sampleAssumptions('EGP', content.store.assumptions), period: '13w' });
    return { info, kept: perHundred(current.pnl).kept };
  };
  const earlier = known.get(content);
  if (earlier) return earlier;
  const measured = queue.then(run);
  known.set(content, measured);
  queue = measured.catch(() => undefined);
  return measured;
}

/** Null while it is being worked out. */
export function useMeasured(content: SampleContent | null): Measured | null {
  const [latest, setLatest] = useState<{ content: SampleContent; measured: Measured } | null>(null);
  useEffect(() => {
    if (!content) return;
    let wanted = true;
    measure(content).then(
      (measured) => wanted && setLatest({ content, measured }),
      (error: unknown) => console.error(error),
    );
    return () => {
      wanted = false;
    };
  }, [content]);
  return latest?.content === content ? (latest?.measured ?? null) : null;
}
