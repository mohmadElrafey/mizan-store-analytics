import { TooManyRowsError } from '../ingest/buildDataset';
import { UnclosedQuoteError } from '../ingest/csvParser';
import { createEngine } from './engine';
import type { ErrorCode, FromWorker, Method, Request, ToWorker } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const handlers = createEngine();
const running = new Map<number, AbortController>();

const send = (message: FromWorker): void => scope.postMessage(message);

function codeFor(error: unknown, method: Method): ErrorCode {
  if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
  if (error instanceof UnclosedQuoteError) return 'unclosedQuote';
  if (error instanceof TooManyRowsError) return 'tooManyRows';
  return method === 'save' || method === 'restore' || method === 'forget' ? 'storage' : 'unexpected';
}

async function answer<M extends Method>({ id, method, args }: Extract<Request, { method: M }>): Promise<void> {
  const controller = new AbortController();
  running.set(id, controller);
  let lastProgress = 0;
  const progress = (fraction: number): void => {
    // Sixty updates a second would cost more than the parsing itself.
    const now = performance.now();
    if (now - lastProgress < 50) return;
    lastProgress = now;
    send({ id, progress: fraction });
  };
  try {
    const handler = handlers[method] as (input: typeof args, context: { signal: AbortSignal; progress: typeof progress }) => Promise<unknown>;
    send({ id, result: await handler(args, { signal: controller.signal, progress }) });
  } catch (error) {
    const code = codeFor(error, method);
    if (code === 'unexpected') console.error(error);
    send({ id, error: code, ...(error instanceof UnclosedQuoteError && { detail: error.row }) });
  } finally {
    running.delete(id);
  }
}

scope.addEventListener('message', ({ data }: MessageEvent<ToWorker>) => {
  if ('cancel' in data) running.get(data.cancel)?.abort();
  else void answer(data);
});
