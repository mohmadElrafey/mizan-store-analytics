import type { SampleContent } from '../sample/content';
import type { AdminError, AdminSample, SessionAnswer } from '../server/routes';

export type Failure = AdminError | 'offline';
export type Answer<T> = { ok: true; value: T } | { ok: false; error: Failure };

async function ask<T>(address: string, method: string, body?: unknown): Promise<Answer<T>> {
  try {
    const response = await fetch(address, {
      method,
      cache: 'no-store',
      ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const answer = (await response.json().catch(() => ({ error: 'unavailable' }))) as T & { error?: AdminError };
    return response.ok && !answer.error ? { ok: true, value: answer } : { ok: false, error: answer.error ?? 'unavailable' };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

export const readSession = (): Promise<Answer<SessionAnswer>> => ask('/api/admin/session', 'GET');
export const signIn = (password: string): Promise<Answer<SessionAnswer>> => ask('/api/admin/session', 'POST', { password });
export const signOut = (): Promise<Answer<SessionAnswer>> => ask('/api/admin/session', 'DELETE');
export const readSample = (): Promise<Answer<AdminSample>> => ask('/api/admin/sample', 'GET');
/** Null content goes back to the original store. */
export const saveSample = (version: number, content: SampleContent | null): Promise<Answer<AdminSample>> => ask('/api/admin/sample', 'PUT', { version, content });
