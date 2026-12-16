import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'mizan_admin';
const LIFETIME_S = 7 * 24 * 60 * 60;
const SHORTEST_PASSWORD = 12;
const SHORTEST_SECRET = 32;

export interface AdminConfig {
  password: string;
  secret: string;
}

/** Null when the variables are missing or too short. There is no default, so there is nothing to guess. */
export function readAdminConfig({ ADMIN_PASSWORD, SESSION_SECRET }: NodeJS.ProcessEnv = process.env): AdminConfig | null {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < SHORTEST_PASSWORD) return null;
  if (!SESSION_SECRET || SESSION_SECRET.length < SHORTEST_SECRET) return null;
  return { password: ADMIN_PASSWORD, secret: SESSION_SECRET };
}

/** Hashing first makes both sides the same length, which the constant-time comparison needs. */
function sameText(a: string, b: string): boolean {
  const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export const isPassword = (given: string, { password }: AdminConfig): boolean => sameText(given, password);

/** The key depends on the secret and the password, so changing either one ends every session. */
function signature(expires: string, { password, secret }: AdminConfig): string {
  const key = createHmac('sha256', secret).update(`mizan session\n${password}`).digest();
  return createHmac('sha256', key).update(expires).digest('base64url');
}

export function createSession(config: AdminConfig, now: number): string {
  const expires = String(Math.floor(now / 1000) + LIFETIME_S);
  return `${expires}.${signature(expires, config)}`;
}

export function isSession(token: string, config: AdminConfig, now: number): boolean {
  const [expires = '', signed = '', ...rest] = token.split('.');
  if (rest.length > 0 || !/^\d{1,12}$/.test(expires)) return false;
  return sameText(signed, signature(expires, config)) && Number(expires) * 1000 > now;
}

export function sessionFrom(request: Request): string {
  const cookies = (request.headers.get('cookie') ?? '').split(';').map((pair) => pair.trim());
  return cookies.find((pair) => pair.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
}

/** An empty token clears the cookie. Only `vite dev` goes without Secure. */
export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === 'development' ? '' : '; Secure';
  return `${COOKIE}=${token}; Path=/; Max-Age=${token ? LIFETIME_S : 0}; HttpOnly; SameSite=Strict${secure}`;
}

/** Counted per address without keeping the address itself. */
export const addressKey = (address: string, { secret }: AdminConfig): string =>
  createHmac('sha256', secret).update(address).digest('base64url').slice(0, 22);
