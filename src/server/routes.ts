import type { SampleContent } from '../sample/content.js';
import { contentSchema } from '../sample/schema.js';
import { addressKey, type AdminConfig, createSession, isPassword, isSession, readAdminConfig, sessionCookie, sessionFrom } from './session.js';
import { getStore } from './store/index.js';
import type { ContentStore, StoredContent } from './store/types.js';

export interface Deps {
  /** Null when there is no database. */
  store: ContentStore | null;
  /** Null when the password or the secret is missing or too short. */
  config: AdminConfig | null;
  now: () => number;
}
export type Route = (request: Request, deps: Deps) => Promise<Response>;

export type AdminError = 'notConfigured' | 'signedOut' | 'forbidden' | 'wrongPassword' | 'tooManyAttempts' | 'tooLarge' | 'invalid' | 'conflict' | 'method' | 'unavailable';
export interface SessionAnswer {
  configured: boolean;
  signedIn: boolean;
}
export interface AdminSample {
  version: number;
  /** Null when the site shows the original store. */
  content: SampleContent | null;
  savedAt: number | null;
  /** Something was saved but no longer fits the rules, so the site shows the original store. */
  unreadable: boolean;
}

const ATTEMPTS = { window: 10 * 60_000, perAddress: 8, inTotal: 60 };
const LARGEST_SIGN_IN = 1_000;
/** Every list filled to its limit stays below this. */
const LARGEST_CONTENT = 300_000;

/** Turns a route into what both Vercel and the local server call. */
export function serve(route: Route): { fetch: (request: Request) => Promise<Response> } {
  return {
    async fetch(request) {
      try {
        return await route(request, { store: getStore(), config: readAdminConfig(), now: Date.now });
      } catch (error) {
        console.error('Request failed:', error);
        return refuse(503, 'unavailable');
      }
    },
  };
}

/** What every visitor's page reads. Nothing about the visitor is looked at or written down. */
export const publicSample: Route = async (request, { store }) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return refuse(405, 'method');
  const saved = (await store?.read()) ?? null;
  const version = saved?.version ?? 0;
  // One second at the edge is enough to keep a crowd of open pages away from the database.
  const headers = { ETag: `"${version}"`, 'Cache-Control': 'public, max-age=0, s-maxage=1, must-revalidate' };
  if (request.headers.get('if-none-match')?.replace('W/', '') === headers.ETag) return new Response(null, { status: 304, headers });
  return Response.json({ version, content: readContent(saved).content }, { headers });
};

export const adminSession: Route = async (request, { store, config, now }) => {
  const configured = store !== null && config !== null;
  if (request.method === 'GET') {
    const signedIn = configured && isSession(sessionFrom(request), config, now());
    return answer({ configured, signedIn } satisfies SessionAnswer);
  }
  if (!isSameOrigin(request)) return refuse(403, 'forbidden');
  if (request.method === 'DELETE') return answer({ configured, signedIn: false } satisfies SessionAnswer, { 'Set-Cookie': sessionCookie('') });
  if (request.method !== 'POST') return refuse(405, 'method');
  if (!configured) return refuse(503, 'notConfigured');

  const body = await readJson(request, LARGEST_SIGN_IN);
  if (body instanceof Response) return body;
  // Vercel sets this header itself and drops whatever the client sent.
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const attempts = (key: string): Promise<number> => store.countHit(`sign-in ${key}`, ATTEMPTS.window, now());
  // An address over its own limit is not added to the total, so it cannot lock everybody else out alone.
  const blocked = (await attempts(addressKey(address, config))) > ATTEMPTS.perAddress || (await attempts('all')) > ATTEMPTS.inTotal;
  if (blocked) return refuse(429, 'tooManyAttempts');

  const password = (body as { password?: unknown } | null)?.password;
  if (typeof password !== 'string' || !isPassword(password, config)) return refuse(401, 'wrongPassword');
  return answer({ configured, signedIn: true } satisfies SessionAnswer, { 'Set-Cookie': sessionCookie(createSession(config, now())) });
};

/** GET reads the document for the dashboard, PUT replaces it; null content goes back to the original store. */
export const adminSample: Route = async (request, { store, config, now }) => {
  if (!store || !config) return refuse(503, 'notConfigured');
  if (!isSession(sessionFrom(request), config, now())) return refuse(401, 'signedOut');
  if (request.method === 'GET') {
    const saved = await store.read();
    return answer({ version: saved?.version ?? 0, savedAt: saved?.savedAt ?? null, ...readContent(saved) } satisfies AdminSample);
  }
  if (request.method !== 'PUT') return refuse(405, 'method');
  if (!isSameOrigin(request)) return refuse(403, 'forbidden');

  const body = await readJson(request, LARGEST_CONTENT);
  if (body instanceof Response) return body;
  const { version, content } = (body ?? {}) as { version?: unknown; content?: unknown };
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) return refuse(400, 'invalid');
  const checked = contentSchema.nullable().safeParse(content);
  if (!checked.success) return refuse(400, 'invalid');

  const savedAt = now();
  const saved = await store.save(version, checked.data, savedAt);
  if (saved === null) return refuse(409, 'conflict');
  return answer({ version: saved, content: checked.data, savedAt, unreadable: false } satisfies AdminSample);
};

/** A document that no longer fits the rules must not reach the site: visitors get the original store. */
function readContent(saved: StoredContent | null): Pick<AdminSample, 'content' | 'unreadable'> {
  if (!saved || saved.doc === null) return { content: null, unreadable: false };
  const checked = contentSchema.safeParse(saved.doc);
  if (checked.success) return { content: checked.data, unreadable: false };
  console.error(`The saved sample store (version ${saved.version}) does not fit the rules:`, checked.error.issues.slice(0, 5));
  return { content: null, unreadable: true };
}

/** Browsers send Origin with every write; a request without one, or from another site, is refused. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}

/** The parsed body, or the refusal to send back. */
async function readJson(request: Request, limit: number): Promise<unknown> {
  if (Number(request.headers.get('content-length') ?? 0) > limit) return refuse(413, 'tooLarge');
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > limit) return refuse(413, 'tooLarge');
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return refuse(400, 'invalid');
  }
}

const answer = (body: object, headers: Record<string, string> = {}, status = 200): Response => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const refuse = (status: number, error: AdminError): Response => answer({ error }, {}, status);
