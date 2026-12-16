import { type ContentStore, windowEnd } from './types.js';

/** For local work and tests. Data lives in one process and is gone when it stops. */
export function createMemoryStore(): ContentStore {
  let saved: { json: string; version: number; savedAt: number } | null = null;
  const hits = new Map<string, { count: number; endsAt: number }>();

  return {
    async read() {
      return saved && { doc: JSON.parse(saved.json) as unknown, version: saved.version, savedAt: saved.savedAt };
    },

    async save(expectedVersion, doc, now) {
      if ((saved?.version ?? 0) !== expectedVersion) return null;
      saved = { json: JSON.stringify(doc), version: expectedVersion + 1, savedAt: now };
      return saved.version;
    },

    async countHit(key, windowMs, now) {
      for (const [other, { endsAt }] of hits) if (endsAt <= now) hits.delete(other);
      const entry = hits.get(key) ?? { count: 0, endsAt: windowEnd(windowMs, now) };
      entry.count += 1;
      hits.set(key, entry);
      return entry.count;
    },
  };
}
