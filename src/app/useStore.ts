import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis } from '../domain/analysis';
import { type Assumptions, carryAssumptions, type Currency, importAssumptions, sameAssumptions, sampleAssumptions } from '../domain/assumptions';
import type { DatasetInfo } from '../domain/coverage';
import type { PeriodId } from '../domain/period';
import type { Locale } from '../i18n/locale';
import type { SampleVersion } from '../sample/content';
import { EngineClient } from '../worker/client';
import { ORIGINAL, sampleToOpen, watchSample } from './sampleContent';

/** The dataset open in the worker, as far as the page needs to know about it. */
export interface OpenBook {
  /** Null for the sample store. */
  fileName: string | null;
  info: DatasetInfo;
  /** Changes whenever the worker holds different orders, so the analysis is asked for again. */
  revision: number;
  kept: boolean;
}

/** The owner of the demo changed the sample store while this page was showing it. */
export type SampleUpdate = 'shown' | 'offered';

export interface Store {
  engine: EngineClient;
  book: OpenBook | null;
  analysis: Analysis | null;
  assumptions: Assumptions;
  period: PeriodId;
  failed: boolean;
  setPeriod: (period: PeriodId) => void;
  setAssumptions: (next: Assumptions) => void;
  resetAssumptions: () => void;
  openImported: (fileName: string, info: DatasetInfo, currency: Currency) => void;
  setKept: (kept: boolean) => Promise<boolean>;
  removeData: () => Promise<void>;
  retry: () => void;
  sampleUpdate: SampleUpdate | null;
  showSampleUpdate: () => void;
  dismissSampleUpdate: () => void;
}

const DEFAULT_PERIOD: PeriodId = '13w';
const startingFigures = (currency: Currency, { content }: SampleVersion): Assumptions => sampleAssumptions(currency, content?.store.assumptions);

/** While `busy`, the visitor is in the middle of something and the sample store must not change under it. */
export function useStore(locale: Locale, currency: Currency, setCurrency: (currency: Currency) => void, busy: boolean): Store {
  const [engine] = useState(() => new EngineClient());
  const [book, setBook] = useState<OpenBook | null>(null);
  const [assumptions, setAssumptions] = useState<Assumptions>(() => sampleAssumptions(currency));
  const [period, setPeriod] = useState<PeriodId>(DEFAULT_PERIOD);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [failed, setFailed] = useState(false);
  /** The sample store as shown, and the newest one the server told about. */
  const [sample, setSample] = useState(ORIGINAL);
  const [latestSample, setLatestSample] = useState(ORIGINAL);
  const [updateShown, setUpdateShown] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState(0);
  const revision = useRef(0);

  const open = useCallback((fileName: string | null, info: DatasetInfo, kept: boolean) => {
    revision.current += 1;
    setBook({ fileName, info, kept, revision: revision.current });
    setFailed(false);
  }, []);

  /**
   * Opens the sample store together with its figures: new figures over the old orders, or the reverse, would
   * flash a result that was never true. Returns whether it was opened, as a file opened meanwhile wins.
   */
  const figuresCurrency = useRef(currency);
  const loadSample = useCallback(
    async (nextLocale: Locale, nextCurrency: Currency, version: SampleVersion, figures: (current: Assumptions) => Assumptions): Promise<boolean> => {
      const load = (chosen: SampleVersion['content']) => engine.call('loadSample', { locale: nextLocale, currency: nextCurrency, content: chosen });
      try {
        const info = await load(version.content).catch(() => load(null));
        if (info) {
          open(null, info, false);
          // Amounts in another currency mean nothing here, so those always start again.
          setAssumptions(figuresCurrency.current === nextCurrency ? figures : startingFigures(nextCurrency, version));
          figuresCurrency.current = nextCurrency;
        }
        return info !== null;
      } catch {
        setFailed(true);
        return false;
      }
    },
    [engine, open],
  );

  const sampleKey = useRef(`${locale} ${currency}`);
  /** Counts the choices of what to show, so that a late answer from the server cannot undo a newer one. */
  const choice = useRef(0);
  const openSample = useCallback(async () => {
    const turn = ++choice.current;
    const saved = await sampleToOpen();
    if (turn !== choice.current) return;
    sampleKey.current = `${locale} ${currency}`;
    setSample(saved);
    setLatestSample(saved);
    setPeriod(DEFAULT_PERIOD);
    await loadSample(locale, currency, saved, () => startingFigures(currency, saved));
  }, [loadSample, locale, currency]);

  // First visit: a file the owner chose to keep, otherwise the sample store.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const saved = await engine.call('restore', null).catch(() => null);
      if (!saved) return openSample();
      setCurrency(saved.meta.currency);
      setAssumptions(saved.meta.assumptions);
      setPeriod('all');
      open(saved.meta.fileName, saved.info, true);
    })();
  }, [engine, openSample, open, setCurrency]);

  // The sample store speaks the visitor's language and currency, so it is written again when they change.
  const isSample = book !== null && book.fileName === null;
  useEffect(() => {
    const key = `${locale} ${currency}`;
    if (!isSample || sampleKey.current === key) return;
    sampleKey.current = key;
    void loadSample(locale, currency, sample, (current) => current);
  }, [isSample, locale, currency, sample, loadSample]);

  // Only a page that shows the sample store asks the server about it. With the visitor's own file open
  // there is nothing to ask, so nothing is sent.
  useEffect(() => {
    if (!isSample) return;
    return watchSample((answer) => setLatestSample((known) => (known.version === answer.version ? known : answer)));
  }, [isSample]);

  const updateWaits = isSample && latestSample.version !== sample.version;
  const figuresMoved = !sameAssumptions(assumptions, startingFigures(currency, sample));
  const showSampleUpdate = useCallback(async () => {
    const follow = (current: Assumptions): Assumptions => carryAssumptions(current, startingFigures(currency, sample), startingFigures(currency, latestSample));
    if (!(await loadSample(locale, currency, latestSample, follow))) return;
    setSample(latestSample);
    setUpdateShown(true);
  }, [loadSample, locale, currency, sample, latestSample]);

  // Figures the visitor moved are their work: the new store is then offered, not put in their place.
  useEffect(() => {
    if (!updateWaits || figuresMoved || busy) return;
    void (async () => showSampleUpdate())();
  }, [updateWaits, figuresMoved, busy, showSampleUpdate]);
  const updateOffered = updateWaits && figuresMoved && latestSample.version !== dismissedVersion;
  const dismissSampleUpdate = useCallback(() => {
    setUpdateShown(false);
    setDismissedVersion(latestSample.version);
  }, [latestSample.version]);

  // While a slider moves, at most one request is in flight and only the newest one waits behind it.
  const inFlight = useRef(false);
  const waiting = useRef<(() => void) | null>(null);
  const bookRevision = book?.revision;
  useEffect(() => {
    if (bookRevision === undefined) return;
    const ask = async (): Promise<void> => {
      inFlight.current = true;
      try {
        setAnalysis(await engine.call('analyse', { assumptions, period }));
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        inFlight.current = false;
        const next = waiting.current;
        waiting.current = null;
        next?.();
      }
    };
    if (inFlight.current) waiting.current = () => void ask();
    else void ask();
  }, [engine, bookRevision, assumptions, period]);

  const setKept = useCallback(
    async (kept: boolean): Promise<boolean> => {
      try {
        if (kept && book?.fileName) await engine.call('save', { fileName: book.fileName, currency, assumptions });
        else await engine.call('forget', null);
        setBook((current) => current && { ...current, kept });
        return true;
      } catch {
        return false;
      }
    },
    [engine, book, currency, assumptions],
  );

  // A kept file remembers the latest assumptions too.
  const keptName = book?.kept ? book.fileName : null;
  useEffect(() => {
    if (!keptName) return;
    const timer = setTimeout(() => {
      engine.call('save', { fileName: keptName, currency, assumptions }).catch(() => undefined);
    }, 600);
    return () => clearTimeout(timer);
  }, [engine, keptName, currency, assumptions]);

  const openImported = useCallback(
    (fileName: string, info: DatasetInfo, chosen: Currency) => {
      choice.current++;
      setCurrency(chosen);
      setAssumptions(importAssumptions(chosen));
      setPeriod('all');
      open(fileName, info, false);
    },
    [open, setCurrency],
  );

  const removeData = useCallback(async () => {
    await engine.call('forget', null).catch(() => undefined);
    await openSample();
  }, [engine, openSample]);

  return useMemo(
    () => ({
      engine,
      book,
      analysis,
      assumptions,
      period,
      failed,
      setPeriod,
      setAssumptions,
      resetAssumptions: () => setAssumptions(book?.fileName ? importAssumptions(currency) : startingFigures(currency, sample)),
      openImported,
      setKept,
      removeData,
      retry: () => {
        if (book) setBook({ ...book, revision: ++revision.current });
        else void openSample();
      },
      sampleUpdate: updateOffered ? 'offered' : updateShown && isSample ? 'shown' : null,
      showSampleUpdate: () => void showSampleUpdate(),
      dismissSampleUpdate,
    }),
    [engine, book, analysis, assumptions, period, failed, openSample, openImported, setKept, removeData, currency, sample, updateOffered, updateShown, isSample, showSampleUpdate, dismissSampleUpdate],
  );
}
