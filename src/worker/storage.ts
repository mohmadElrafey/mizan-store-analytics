import type { Dataset } from '../domain/dataset';
import type { SavedMeta } from './protocol';

const DATABASE = 'mizan';
const STORE = 'store';
const KEY = 'current';
/** Bump when the shape of Dataset changes: an old copy is then dropped, not misread. */
const VERSION = 1;

interface Saved {
  version: number;
  meta: SavedMeta;
  dataset: Dataset;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB is not available'));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB failed'));
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB aborted'));
    });
  } finally {
    database.close();
  }
}

export async function saveCurrent(meta: SavedMeta, dataset: Dataset): Promise<void> {
  const record: Saved = { version: VERSION, meta, dataset };
  await run('readwrite', (store) => store.put(record, KEY));
}

export async function loadCurrent(): Promise<Saved | null> {
  const record = await run<unknown>('readonly', (store) => store.get(KEY));
  return isSaved(record) ? record : null;
}

export async function removeCurrent(): Promise<void> {
  await run('readwrite', (store) => store.delete(KEY));
}

function isSaved(value: unknown): value is Saved {
  if (typeof value !== 'object' || value === null) return false;
  const { version, meta, dataset } = value as Partial<Saved>;
  return version === VERSION && typeof meta?.fileName === 'string' && dataset?.lines?.order instanceof Int32Array;
}
