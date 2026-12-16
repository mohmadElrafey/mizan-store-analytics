export interface StoredContent {
  /** As it was saved. Null when the owner went back to the original store. Not trusted: the caller checks it. */
  doc: unknown;
  version: number;
  savedAt: number;
}

/**
 * Keeps one versioned document and the counters of sign-in attempts. Times are passed in, never read from
 * the database clock, so both drivers behave the same and can be tested without waiting.
 */
export interface ContentStore {
  /** Null until the first save. */
  read(): Promise<StoredContent | null>;
  /**
   * Writes only if nobody else has since `expectedVersion` (0 when there was nothing). Returns the new
   * version, or null when somebody was faster. Versions only go up, also when the original is restored.
   */
  save(expectedVersion: number, doc: unknown, now: number): Promise<number | null>;
  /** Counts a hit on `key` in the current window and returns the total so far. */
  countHit(key: string, windowMs: number, now: number): Promise<number>;
}

/** Windows are aligned to the clock, so every server instance agrees on where one ends. */
export const windowEnd = (windowMs: number, now: number): number => (Math.floor(now / windowMs) + 1) * windowMs;
