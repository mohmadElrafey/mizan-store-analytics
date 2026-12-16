import { useEffect, useState } from 'react';
import type { SampleContent } from '../sample/content';
import type { Failure } from './api';
import { findMistakes, type Mistake, type Mistakes } from './edit';
import type { Desk } from './useDesk';

interface FormSettings<Draft> {
  desk: Desk;
  initial: Draft;
  /** The content with what was typed put in place. */
  apply: (content: SampleContent, draft: Draft) => SampleContent;
  /** Where the edited part sits in that content. */
  part: (content: SampleContent) => (string | number)[];
  /** Rules that only make sense while typing, and so are not in the schema. */
  check?: ((draft: Draft) => Record<string, Mistake>) | undefined;
}

export interface Form<Draft> {
  draft: Draft;
  set: (change: Partial<Draft>) => void;
  reset: () => void;
  dirty: boolean;
  saving: boolean;
  /** Empty until the first attempt to save; from then on they follow the typing. */
  mistakes: Mistakes;
  failure: Failure | null;
  /** Resolves to true once it is live; otherwise the first field to correct gets the focus. */
  submit: (form: HTMLFormElement) => Promise<boolean>;
}

const NONE: Mistakes = { fields: {}, other: null };

export function useForm<Draft extends object>({ desk, initial, apply, part, check }: FormSettings<Draft>): Form<Draft> {
  // Null until something is typed: an untouched form follows what is saved.
  const [typed, setTyped] = useState<Draft | null>(null);
  const draft = typed ?? initial;
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const find = (): Mistakes => {
    const content = apply(desk.content, draft);
    const found = findMistakes(content, part(content));
    return { ...found, fields: { ...check?.(draft), ...found.fields } };
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return {
    draft,
    set: (change) => setTyped((current) => ({ ...(current ?? initial), ...change })),
    reset: () => {
      setTyped(null);
      setTried(false);
      setFailure(null);
    },
    dirty,
    saving,
    mistakes: tried ? find() : NONE,
    failure,
    submit: async (form) => {
      const { fields, other } = find();
      if (other || Object.keys(fields).length > 0) {
        setTried(true);
        requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
        return false;
      }
      setSaving(true);
      const problem = await desk.save((content) => apply(content, draft));
      setSaving(false);
      setFailure(problem);
      if (!problem) {
        setTried(false);
        setTyped(null);
      }
      return problem === null;
    },
  };
}
