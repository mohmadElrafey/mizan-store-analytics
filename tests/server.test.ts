import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SampleContent } from '../src/sample/content';
import { DEFAULT_CONTENT } from '../src/sample/defaults';
import { type AdminSample, adminSample, adminSession, type Deps, publicSample, type Route } from '../src/server/routes';
import { type AdminConfig, createSession, isSession, readAdminConfig } from '../src/server/session';
import { createMemoryStore } from '../src/server/store/memory';
import { createPostgresStore } from '../src/server/store/postgres';
import type { ContentStore } from '../src/server/store/types';

const NOW = Date.UTC(2026, 11, 16, 12);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const SITE = 'https://mizan.example';
const config: AdminConfig = { password: 'a password of the tests', secret: 'a secret that is long enough for tests' };
const edited: SampleContent = { ...structuredClone(DEFAULT_CONTENT), store: { ...DEFAULT_CONTENT.store, ordersPerDay: 12 } };

const database = new PGlite();
afterAll(() => database.close());

describe.each<[string, () => Promise<ContentStore>]>([
  ['memory', async () => createMemoryStore()],
  [
    'postgres',
    async () => {
      await database.exec('DROP TABLE IF EXISTS mizan_content, mizan_rate_limits');
      return createPostgresStore({ query: (sql, params) => database.query(sql, params), exec: (sql) => database.exec(sql) });
    },
  ],
])('the %s store', (_, openStore) => {
  let store: ContentStore;
  beforeEach(async () => {
    store = await openStore();
  });

  it('is empty until the first save, then returns exactly what was saved', async () => {
    expect(await store.read()).toBeNull();
    expect(await store.save(0, edited, NOW)).toBe(1);
    expect(await store.read()).toEqual({ doc: edited, version: 1, savedAt: NOW });
  });

  it('saves only over the version that was read', async () => {
    await store.save(0, edited, NOW);
    expect(await store.save(0, DEFAULT_CONTENT, NOW)).toBeNull();
    expect(await store.save(1, DEFAULT_CONTENT, NOW)).toBe(2);
    expect(await store.save(1, edited, NOW)).toBeNull();
    expect(await store.save(7, edited, NOW)).toBeNull();
    expect((await store.read())?.doc).toEqual(DEFAULT_CONTENT);
  });

  it('lets one of two simultaneous saves through', async () => {
    const results = await Promise.all([store.save(0, edited, NOW), store.save(0, DEFAULT_CONTENT, NOW)]);
    expect(results.filter((version) => version === 1)).toHaveLength(1);
  });

  it('keeps counting versions when the original is restored', async () => {
    await store.save(0, edited, NOW);
    expect(await store.save(1, null, NOW + 1)).toBe(2);
    expect(await store.read()).toEqual({ doc: null, version: 2, savedAt: NOW + 1 });
  });

  it('counts per key and starts again in the next window', async () => {
    expect(await store.countHit('a', 10 * MINUTE, NOW)).toBe(1);
    expect(await store.countHit('a', 10 * MINUTE, NOW + 1)).toBe(2);
    expect(await store.countHit('b', 10 * MINUTE, NOW)).toBe(1);
    expect(await store.countHit('a', 10 * MINUTE, NOW + 10 * MINUTE)).toBe(1);
  });
});

describe('a session', () => {
  const token = createSession(config, NOW);

  it('holds for seven days', () => {
    expect(isSession(token, config, NOW)).toBe(true);
    expect(isSession(token, config, NOW + 7 * DAY - 1000)).toBe(true);
    expect(isSession(token, config, NOW + 7 * DAY)).toBe(false);
  });

  it('cannot be made longer, forged or cut', () => {
    const [expires = '', signature = ''] = token.split('.');
    for (const forged of [`${Number(expires) + 1}.${signature}`, `${expires}.`, expires, '', '.', `${token}.x`, `${expires}.${signature.slice(1)}`, `9e15.${signature}`]) {
      expect(isSession(forged, config, NOW)).toBe(false);
    }
  });

  it('ends when the password or the secret changes', () => {
    expect(isSession(token, { ...config, password: 'another password' }, NOW)).toBe(false);
    expect(isSession(token, { ...config, secret: `${config.secret}!` }, NOW)).toBe(false);
  });

  it('needs a long enough password and secret, and has no default for either', () => {
    const variables = { ADMIN_PASSWORD: 'x'.repeat(12), SESSION_SECRET: 'y'.repeat(32) } as NodeJS.ProcessEnv;
    expect(readAdminConfig(variables)).not.toBeNull();
    expect(readAdminConfig({} as NodeJS.ProcessEnv)).toBeNull();
    expect(readAdminConfig({ ...variables, ADMIN_PASSWORD: 'x'.repeat(11) })).toBeNull();
    expect(readAdminConfig({ ...variables, SESSION_SECRET: 'y'.repeat(31) })).toBeNull();
  });
});

describe('the routes', () => {
  let deps: Deps;
  let time = NOW;
  beforeEach(() => {
    time = NOW;
    deps = { store: createMemoryStore(), config, now: () => time };
  });

  interface Call {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    /** Null for a visitor. */
    session?: string | null;
  }
  const call = (route: Route, { method = 'GET', body, headers = {}, session = createSession(config, NOW) }: Call = {}): Promise<Response> =>
    route(
      new Request(`${SITE}/api`, {
        method,
        headers: { host: 'mizan.example', origin: SITE, ...(session !== null && { cookie: `other=1; mizan_admin=${session}` }), ...headers },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
      deps,
    );
  const errorOf = async (response: Response): Promise<unknown> => [response.status, ((await response.json()) as { error: string }).error];
  const save = (version: number, content: unknown): Promise<Response> => call(adminSample, { method: 'PUT', body: { version, content } });
  const attempt = (password: string, address = '1.1.1.1'): Promise<Response> =>
    call(adminSession, { method: 'POST', session: null, body: { password }, headers: { 'x-forwarded-for': address } });

  it('tell visitors there is nothing but the original until something is saved', async () => {
    expect(await (await call(publicSample, { session: null })).json()).toEqual({ version: 0, content: null });
    await save(0, edited);
    expect(await (await call(publicSample, { session: null })).json()).toEqual({ version: 1, content: edited });
  });

  it('answer a page that is up to date without sending the store again', async () => {
    await save(0, edited);
    const { status } = await call(publicSample, { headers: { 'if-none-match': 'W/"1"' } });
    expect(status).toBe(304);
    expect((await call(publicSample, { headers: { 'if-none-match': '"0"' } })).status).toBe(200);
  });

  it('take nothing from visitors', async () => {
    expect((await call(publicSample, { method: 'POST', body: { orders: 'a file' }, session: null })).status).toBe(405);
    for (const session of [null, '', 'nonsense', createSession({ ...config, password: 'another' }, NOW), createSession(config, NOW - 8 * DAY)]) {
      expect(await errorOf(await call(adminSample, { session }))).toEqual([401, 'signedOut']);
      expect(await errorOf(await call(adminSample, { method: 'PUT', body: { version: 0, content: edited }, session }))).toEqual([401, 'signedOut']);
    }
    expect(await deps.store?.read()).toBeNull();
  });

  it('refuse writes that did not come from the site itself', async () => {
    for (const origin of ['https://elsewhere.example', 'null', '']) {
      expect(await errorOf(await call(adminSample, { method: 'PUT', body: { version: 0, content: edited }, headers: { origin } }))).toEqual([403, 'forbidden']);
      expect(await errorOf(await call(adminSession, { method: 'POST', body: config, headers: { origin } }))).toEqual([403, 'forbidden']);
    }
  });

  it('refuse a save over a version somebody else replaced', async () => {
    expect((await save(0, edited)).status).toBe(200);
    expect(await errorOf(await save(0, DEFAULT_CONTENT))).toEqual([409, 'conflict']);
    expect((await deps.store?.read())?.doc).toEqual(edited);
  });

  it('go back to the original with a new version, so open pages notice', async () => {
    await save(0, edited);
    const answer = (await (await save(1, null)).json()) as AdminSample;
    expect(answer).toMatchObject({ version: 2, content: null, unreadable: false });
    expect(await (await call(publicSample)).json()).toEqual({ version: 2, content: null });
  });

  it('refuse content that breaks a rule, is too large or is not JSON', async () => {
    expect(await errorOf(await save(0, { ...edited, products: [] }))).toEqual([400, 'invalid']);
    expect(await errorOf(await save(0, undefined))).toEqual([400, 'invalid']);
    expect(await errorOf(await save(-1, edited))).toEqual([400, 'invalid']);
    expect(await errorOf(await save(0, 'x'.repeat(400_000)))).toEqual([413, 'tooLarge']);
    const broken = new Request(SITE, { method: 'PUT', headers: { host: 'mizan.example', origin: SITE, cookie: `mizan_admin=${createSession(config, NOW)}` }, body: '{' });
    expect(await errorOf(await adminSample(broken, deps))).toEqual([400, 'invalid']);
  });

  it('show the original when what is stored no longer fits, and say so to the owner', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await deps.store?.save(0, { products: 'from another age' }, NOW);
    expect(await (await call(publicSample)).json()).toEqual({ version: 1, content: null });
    expect(await (await call(adminSample)).json()).toMatchObject({ version: 1, content: null, unreadable: true });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    // Saving from there replaces it.
    expect((await save(1, edited)).status).toBe(200);
  });

  it('sign in with the password and give a cookie scripts cannot read', async () => {
    const response = await attempt(config.password);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^mizan_admin=\d+\.[\w-]+; Path=\/; Max-Age=604800; HttpOnly; SameSite=Strict; Secure$/);
    const session = /mizan_admin=([^;]+)/.exec(cookie)?.[1] ?? '';
    expect((await call(adminSample, { session })).status).toBe(200);
    expect(await (await call(adminSession, { session })).json()).toEqual({ configured: true, signedIn: true });
  });

  it('clear the cookie on sign-out', async () => {
    expect((await call(adminSession, { method: 'DELETE' })).headers.get('set-cookie')).toMatch(/^mizan_admin=; Path=\/; Max-Age=0;/);
  });

  it('stop an address after eight attempts, even with the right password, and let others in', async () => {
    for (let i = 0; i < 8; i++) expect(await errorOf(await attempt('wrong'))).toEqual([401, 'wrongPassword']);
    expect(await errorOf(await attempt(config.password))).toEqual([429, 'tooManyAttempts']);
    expect((await attempt(config.password, '2.2.2.2')).status).toBe(200);
    time += 10 * MINUTE;
    expect((await attempt(config.password)).status).toBe(200);
  });

  it('stop everybody after sixty attempts in total', async () => {
    for (let i = 0; i < 60; i++) await attempt('wrong', `10.0.0.${i}`);
    expect(await errorOf(await attempt(config.password, '3.3.3.3'))).toEqual([429, 'tooManyAttempts']);
  });

  it('are closed without a password, a secret or a database, while the site goes on', async () => {
    for (const missing of [{ config: null }, { store: null }]) {
      deps = { ...deps, ...missing };
      expect(await (await call(adminSession)).json()).toEqual({ configured: false, signedIn: false });
      expect(await errorOf(await call(adminSample))).toEqual([503, 'notConfigured']);
      expect(await errorOf(await attempt(config.password))).toEqual([503, 'notConfigured']);
    }
    expect(await (await call(publicSample)).json()).toEqual({ version: 0, content: null });
  });
});
