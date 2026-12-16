import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { type Connect, loadEnv, type Plugin } from 'vite';
import adminSample from './api/admin/sample.js';
import adminSession from './api/admin/session.js';
import sample from './api/sample.js';

const ROUTES: Record<string, { fetch: (request: Request) => Promise<Response> }> = {
  '/api/sample': sample,
  '/api/admin/session': adminSession,
  '/api/admin/sample': adminSample,
};
const VARIABLES = ['ADMIN_PASSWORD', 'SESSION_SECRET', 'DATABASE_URL', 'ALLOW_MEMORY_STORE'];

/** Serves the functions of api/ from `vite dev` and `vite preview`, so one command runs everything. */
export function localApi(): Plugin {
  const install = (middlewares: Connect.Server, mode: string): void => {
    // Vite keeps .env files to itself; the functions read process.env, as they do on Vercel.
    const file = loadEnv(mode, process.cwd(), VARIABLES);
    for (const name of VARIABLES) if (file[name] !== undefined) process.env[name] ??= file[name];
    middlewares.use((incoming, outgoing, next) => {
      const route = ROUTES[(incoming.url ?? '').split('?')[0] ?? ''];
      if (!route) return next();
      route.fetch(toRequest(incoming)).then((response) => send(response, outgoing), next);
    });
  };
  return {
    name: 'local-api',
    configureServer: ({ middlewares, config }) => install(middlewares, config.mode),
    configurePreviewServer: ({ middlewares, config }) => install(middlewares, config.mode),
  };
}

function toRequest(incoming: IncomingMessage): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming.headers)) if (value !== undefined) headers.set(name, String(value));
  headers.set('x-forwarded-for', incoming.socket.remoteAddress ?? '');
  const method = incoming.method ?? 'GET';
  const body = method === 'GET' || method === 'HEAD' ? null : (Readable.toWeb(incoming) as ReadableStream);
  return new Request(`http://${incoming.headers.host ?? 'localhost'}${incoming.url ?? '/'}`, { method, headers, body, duplex: 'half' } as RequestInit);
}

async function send(response: Response, outgoing: ServerResponse): Promise<void> {
  outgoing.statusCode = response.status;
  response.headers.forEach((value, name) => outgoing.setHeader(name, value));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}
