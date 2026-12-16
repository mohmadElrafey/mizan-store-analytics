import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis } from '../domain/analysis';
import { type Assumptions, type Currency, importAssumptions, sampleAssumptions } from '../domain/assumptions';
import type { DatasetInfo } from '../domain/coverage';
import type { PeriodId } from '../domain/period';
import type { Locale } from '../i18n/locale';
import { EngineClient } from '../worker/client';

/** The dataset open in the worker, as far as the page needs to know about it. */
export interface OpenBook {
  /** Null for the sample store. */
  fileName: string | null;
  info: DatasetInfo;
  /** Changes whenever the worker holds different orders, so the analysis is asked for again. */
  revision: number;
  kept: boolean;
}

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
  openSample: () => void;
  openImported: (fileName: string, info: DatasetInfo, currency: Currency) => void;
  setKept: (kept: boolean) => Promise<boolean>;
  removeData: () => Promise<void>;
  retry: () => void;
}

const DEFAULT_PERIOD: PeriodId = '13w';

export function useStore(locale: Locale, currency: Currency, setCurrency: (currency: Currency) => void): Store {
  const [engine] = useState(() => new EngineClient());
  const [book, setBook] = useState<OpenBook | null>(null);
  const [assumptions, setAssumptions] = useState<Assumptions>(() => sampleAssumptions(currency));
  const [period, setPeriod] = useState<PeriodId>(DEFAULT_PERIOD);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [failed, setFailed] = useState(false);
  const revision = useRef(0);

  const open = useCallback((fileName: string | null, info: DatasetInfo, kept: boolean) => {
    revision.current += 1;
    setBook({ fileName, info, kept, revision: revision.current });
    setFailed(false);
  }, []);

  const loadSample = useCallback(
    async (nextLocale: Locale, nextCurrency: Currency) => {
      try {
        open(null, await engine.call('loadSample', { locale: nextLocale, currency: nextCurrency }), false);
      } catch {
        setFailed(true);
      }
    },
    [engine, open],
  );

  // First visit: a file the owner chose to keep, otherwise the sample store.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const saved = await engine.call('restore', null).catch(() => null);
      if (!saved) return loadSample(locale, currency);
      setCurrency(saved.meta.currency);
      setAssumptions(saved.meta.assumptions);
      setPeriod('all');
      open(saved.meta.fileName, saved.info, true);
    })();
  }, [engine, loadSample, locale, currency, open, setCurrency]);

  // The sample store speaks the visitor's language and currency, so it is written again when they change.
  const sampleKey = useRef(`${locale} ${currency}`);
  const isSample = book !== null && book.fileName === null;
  useEffect(() => {
    const key = `${locale} ${currency}`;
    if (!isSample || sampleKey.current === key) return;
    const currencyChanged = !sampleKey.current.endsWith(currency);
    sampleKey.current = key;
    if (currencyChanged) setAssumptions(sampleAssumptions(currency));
    void loadSample(locale, currency);
  }, [isSample, locale, currency, loadSample]);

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

  const openSample = useCallback(() => {
    sampleKey.current = `${locale} ${currency}`;
    setAssumptions(sampleAssumptions(currency));
    setPeriod(DEFAULT_PERIOD);
    void loadSample(locale, currency);
  }, [loadSample, locale, currency]);

  const openImported = useCallback(
    (fileName: string, info: DatasetInfo, chosen: Currency) => {
      setCurrency(chosen);
      setAssumptions(importAssumptions(chosen));
      setPeriod('all');
      open(fileName, info, false);
    },
    [open, setCurrency],
  );

  const removeData = useCallback(async () => {
    await engine.call('forget', null).catch(() => undefined);
    openSample();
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
      resetAssumptions: () => setAssumptions(book?.fileName ? importAssumptions(currency) : sampleAssumptions(currency)),
      openSample,
      openImported,
      setKept,
      removeData,
      retry: () => {
        if (book) setBook({ ...book, revision: ++revision.current });
        else void loadSample(locale, currency);
      },
    }),
    [engine, book, analysis, assumptions, period, failed, openSample, openImported, setKept, removeData, currency, locale, loadSample],
  );
}
