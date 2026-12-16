import type { Api, ErrorCode, FromWorker, Method, ToWorker } from './protocol';

export class EngineError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly detail?: number,
  ) {
    super(code);
    this.name = 'EngineError';
  }
}

interface Pending {
  resolve: (value: never) => void;
  reject: (reason: EngineError) => void;
  onProgress?: (fraction: number) => void;
}

interface CallOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

/** Typed promises over postMessage. */
export class EngineClient {
  private readonly worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;

  constructor() {
    this.worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => this.receive(data));
    this.worker.addEventListener('error', () => {
      for (const { reject } of this.pending.values()) reject(new EngineError('unexpected'));
      this.pending.clear();
    });
  }

  call<M extends Method>(method: M, args: Api[M]['args'], { signal, onProgress }: CallOptions = {}): Promise<Api[M]['result']> {
    const id = this.nextId++;
    return new Promise<Api[M]['result']>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, ...(onProgress && { onProgress }) });
      signal?.addEventListener('abort', () => this.post({ cancel: id }), { once: true });
      this.post({ id, method, args } as ToWorker);
    });
  }

  private post(message: ToWorker): void {
    this.worker.postMessage(message);
  }

  private receive(message: FromWorker): void {
    const entry = this.pending.get(message.id);
    if (!entry) return;
    if ('progress' in message) {
      entry.onProgress?.(message.progress);
      return;
    }
    this.pending.delete(message.id);
    if ('error' in message) entry.reject(new EngineError(message.error, message.detail));
    else entry.resolve(message.result as never);
  }
}
