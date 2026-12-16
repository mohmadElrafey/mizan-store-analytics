import { type ContentStore, windowEnd } from './types.js';

/** The small part of a Postgres client this store needs; `pg` and PGlite both fit it. */
export interface SqlClient {
  query(sql: string, params: unknown[]): Promise<{ rows: unknown[] }>;
  /** Runs several statements at once, without parameters. */
  exec(sql: string): Promise<unknown>;
}

// CREATE ... IF NOT EXISTS is not safe when two cold instances run it at the same moment, so an advisory
// lock makes them take turns. Statements sent together are one transaction, which also holds the lock.
const SCHEMA = `
  SELECT pg_advisory_xact_lock(6414261);
  CREATE TABLE IF NOT EXISTS mizan_content (
    id text PRIMARY KEY,
    doc jsonb,
    version integer NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mizan_rate_limits (
    key text PRIMARY KEY,
    hits integer NOT NULL,
    ends_at timestamptz NOT NULL
  );
`;
const ROW = 'sample';

export function createPostgresStore(client: SqlClient): ContentStore {
  let schemaReady: Promise<unknown> | null = null;
  const ensureSchema = (): Promise<unknown> => {
    schemaReady ??= client.exec(SCHEMA).catch((error: unknown) => {
      schemaReady = null; // Let the next request try again.
      throw error;
    });
    return schemaReady;
  };

  async function query<Row>(sql: string, params: unknown[]): Promise<Row[]> {
    await ensureSchema();
    return (await client.query(sql, params)).rows as Row[];
  }

  return {
    async read() {
      const [row] = await query<{ doc: unknown; version: number; updated_at: Date }>('SELECT doc, version, updated_at FROM mizan_content WHERE id = $1', [ROW]);
      return row ? { doc: row.doc, version: row.version, savedAt: new Date(row.updated_at).getTime() } : null;
    },

    async save(expectedVersion, doc, now) {
      const values = [ROW, doc === null ? null : JSON.stringify(doc), new Date(now)];
      const [row] = await (expectedVersion === 0
        ? query<{ version: number }>(
            `INSERT INTO mizan_content (id, doc, version, updated_at) VALUES ($1, $2::jsonb, 1, $3)
             ON CONFLICT (id) DO NOTHING RETURNING version`,
            values,
          )
        : query<{ version: number }>(
            `UPDATE mizan_content SET doc = $2::jsonb, version = version + 1, updated_at = $3
             WHERE id = $1 AND version = $4 RETURNING version`,
            [...values, expectedVersion],
          ));
      return row?.version ?? null;
    },

    async countHit(key, windowMs, now) {
      await query('DELETE FROM mizan_rate_limits WHERE ends_at <= $1', [new Date(now)]);
      const [row] = await query<{ hits: number }>(
        `INSERT INTO mizan_rate_limits AS r (key, hits, ends_at) VALUES ($1, 1, $2)
         ON CONFLICT (key) DO UPDATE SET hits = r.hits + 1
         RETURNING hits`,
        [key, new Date(windowEnd(windowMs, now))],
      );
      return row?.hits ?? 1;
    },
  };
}
