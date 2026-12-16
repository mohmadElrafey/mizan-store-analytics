import pg from 'pg';
import { createMemoryStore } from './memory.js';
import { createPostgresStore } from './postgres.js';
import type { ContentStore } from './types.js';

// Kept on globalThis so that a restart of the local server does not wipe what was saved.
const holder = globalThis as typeof globalThis & { mizanStore?: ContentStore };

/** Null when nothing is configured: the site then shows the original sample store and cannot be edited. */
export function getStore(): ContentStore | null {
  const { DATABASE_URL, ALLOW_MEMORY_STORE, NODE_ENV } = process.env;
  if (holder.mizanStore) return holder.mizanStore;
  if (DATABASE_URL) holder.mizanStore = openPostgres(DATABASE_URL);
  else if (NODE_ENV === 'development' || ALLOW_MEMORY_STORE === '1') holder.mizanStore = createMemoryStore();
  return holder.mizanStore ?? null;
}

function openPostgres(connectionString: string): ContentStore {
  // Many serverless instances share one database, so each keeps few connections and drops idle ones. A database
  // that stops answering ends in an error, instead of holding the request and one of the connections for minutes.
  const pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 5_000, query_timeout: 5_000 });
  // Without a listener, a connection dropped while idle would crash the process.
  pool.on('error', (error) => console.error('Postgres connection lost:', error.message));
  return createPostgresStore({
    query: (sql, params) => pool.query(sql, params),
    exec: (sql) => pool.query(sql),
  });
}
