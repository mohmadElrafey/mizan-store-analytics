import { useCallback, useRef, useState } from 'react';
import type { SampleContent } from '../sample/content';
import { DEFAULT_CONTENT } from '../sample/defaults';
import type { AdminSample } from '../server/routes';
import { type Failure, readSample, saveSample } from './api';

/** What was on the site before and after the last save, to show what it did to the headline figure. */
export interface LastSave {
  before: SampleContent;
  after: SampleContent;
  restored: boolean;
}

export interface Desk {
  content: SampleContent;
  savedAt: number | null;
  isOriginal: boolean;
  unreadable: boolean;
  saving: boolean;
  /** The server no longer knows this session. What was typed stays on the page while the owner signs in again. */
  sessionEnded: boolean;
  renewSession: () => void;
  lastSave: LastSave | null;
  dismissSave: () => void;
  /** Applies a change to the newest content and saves it. Resolves to null when it is live. */
  save: (change: (content: SampleContent) => SampleContent) => Promise<Failure | null>;
  restore: () => Promise<Failure | null>;
  reload: () => Promise<Failure | null>;
}

const contentOf = ({ content }: AdminSample): SampleContent => content ?? DEFAULT_CONTENT;

export function useDesk(opened: AdminSample): Desk {
  const [current, setCurrent] = useState(opened);
  const [pending, setPending] = useState(0);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [lastSave, setLastSave] = useState<LastSave | null>(null);
  // Saves wait for each other: every one builds on the version the one before it produced.
  const newest = useRef(opened);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const write = useCallback((change: (content: SampleContent) => SampleContent | null): Promise<Failure | null> => {
    const run = async (): Promise<Failure | null> => {
      const before = newest.current;
      const answer = await saveSample(before.version, change(contentOf(before)));
      if (!answer.ok) {
        if (answer.error === 'signedOut') setSessionEnded(true);
        return answer.error;
      }
      newest.current = answer.value;
      setCurrent(answer.value);
      setLastSave({ before: contentOf(before), after: contentOf(answer.value), restored: answer.value.content === null });
      return null;
    };
    setPending((count) => count + 1);
    const result = queue.current.then(run).finally(() => setPending((count) => count - 1));
    queue.current = result;
    return result;
  }, []);

  const reload = useCallback(async () => {
    const answer = await readSample();
    if (!answer.ok) {
      if (answer.error === 'signedOut') setSessionEnded(true);
      return answer.error;
    }
    newest.current = answer.value;
    setCurrent(answer.value);
    setLastSave(null);
    return null;
  }, []);

  return {
    content: contentOf(current),
    savedAt: current.savedAt,
    isOriginal: current.content === null,
    unreadable: current.unreadable,
    saving: pending > 0,
    sessionEnded,
    renewSession: useCallback(() => setSessionEnded(false), []),
    lastSave,
    dismissSave: useCallback(() => setLastSave(null), []),
    save: write,
    restore: useCallback(() => write(() => null), [write]),
    reload,
  };
}
