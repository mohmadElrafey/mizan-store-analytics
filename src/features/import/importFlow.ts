import { useCallback, useRef, useState } from 'react';
import type { Currency } from '../../domain/assumptions';
import type { DatasetInfo } from '../../domain/coverage';
import type { DateOrder } from '../../ingest/dates';
import type { DecimalMark } from '../../ingest/numbers';
import type { Mapping } from '../../ingest/columns';
import type { Format, Inspection } from '../../ingest/readFile';
import { type EngineClient, EngineError } from '../../worker/client';
import type { ImportOutcome } from '../../worker/protocol';

export const MAX_BYTES = 200_000_000;

export type ImportProblem = 'notCsv' | 'empty' | 'tooLarge' | 'failed' | 'unclosedQuote' | 'tooManyRows' | 'cancelled';

export interface Choices {
  mapping: Mapping;
  dateOrder: DateOrder;
  decimalMark: DecimalMark;
  currency: Currency;
}

export type Step =
  | { name: 'choose'; problem?: ImportProblem; row?: number }
  | { name: 'inspecting' }
  | { name: 'map'; file: File; inspection: Inspection; problem?: ImportProblem; row?: number }
  | { name: 'reading'; file: File; inspection: Inspection; progress: number }
  | { name: 'done'; file: File; inspection: Inspection; outcome: ImportOutcome };

/** An Excel workbook is a zip file, and people rename them to .csv. */
async function looksLikeWorkbook(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const oldExcel = bytes[0] === 0xd0 && bytes[1] === 0xcf;
  return zip || oldExcel;
}

function problemFrom(error: unknown): { problem: ImportProblem; row?: number } {
  if (!(error instanceof EngineError)) return { problem: 'failed' };
  switch (error.code) {
    case 'cancelled':
    case 'tooManyRows':
      return { problem: error.code };
    case 'unclosedQuote':
      return { problem: error.code, ...(error.detail !== undefined && { row: error.detail }) };
    default:
      return { problem: 'failed' };
  }
}

/** The steps of opening a file: choose, check the columns, read, see what happened. */
export function useImportFlow(engine: EngineClient, currency: Currency, onImported: (fileName: string, info: DatasetInfo, currency: Currency) => void) {
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [choices, setChoices] = useState<Choices>({ mapping: {}, dateOrder: 'dmy', decimalMark: '.', currency });
  const reading = useRef<AbortController | null>(null);

  const inspect = useCallback(
    async (file: File, forced: Partial<Format> = {}) => {
      if (file.size > MAX_BYTES) return setStep({ name: 'choose', problem: 'tooLarge' });
      setStep({ name: 'inspecting' });
      try {
        if (await looksLikeWorkbook(file)) return setStep({ name: 'choose', problem: 'notCsv' });
        const inspection = await engine.call('inspect', { file, forced });
        if (inspection.preview.length === 0) return setStep({ name: 'choose', problem: 'empty' });
        const { mapping, dates, decimalMark } = inspection;
        setChoices((current) => ({ ...current, mapping, decimalMark, dateOrder: dates.order }));
        setStep({ name: 'map', file, inspection });
      } catch (error) {
        setStep({ name: 'choose', ...problemFrom(error) });
      }
    },
    [engine],
  );

  const read = useCallback(
    async (file: File, inspection: Inspection) => {
      const controller = new AbortController();
      reading.current = controller;
      setStep({ name: 'reading', file, inspection, progress: 0 });
      const { currency: chosen, ...options } = choices;
      try {
        const outcome = await engine.call(
          'importFile',
          { file, format: { encoding: inspection.encoding, delimiter: inspection.delimiter }, options },
          { signal: controller.signal, onProgress: (progress) => setStep({ name: 'reading', file, inspection, progress }) },
        );
        if (outcome.info) onImported(file.name, outcome.info, chosen);
        setStep({ name: 'done', file, inspection, outcome });
      } catch (error) {
        setStep({ name: 'map', file, inspection, ...problemFrom(error) });
      }
    },
    [engine, choices, onImported],
  );

  return {
    step,
    choices,
    setChoices,
    inspect,
    read,
    cancel: useCallback(() => reading.current?.abort(), []),
    backToFile: () => setStep({ name: 'choose' }),
    backToColumns: (file: File, inspection: Inspection) => setStep({ name: 'map', file, inspection }),
  };
}
