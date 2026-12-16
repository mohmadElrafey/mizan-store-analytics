import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { localApi } from './vite.api.js';
import vercel from './vercel.json' with { type: 'json' };

/** The preview server sends the same headers as production, so the policy is exercised before a deploy. */
const productionHeaders = Object.fromEntries(
  vercel.headers
    .filter((rule) => rule.source === '/(.*)')
    .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value] as const)),
);

/** Link previews need an absolute image address. Vercel names the production domain at build time. */
const absoluteShareImage = (domain: string | undefined): Plugin => ({
  name: 'absolute-share-image',
  transformIndexHtml: (html) => (domain ? html.replace('content="/og.png"', `content="https://${domain}/og.png"`) : html),
});

export default defineConfig({
  plugins: [react(), localApi(), absoluteShareImage(process.env.VERCEL_PROJECT_PRODUCTION_URL)],
  // Inlined fonts would be data: URLs, which the content security policy refuses.
  build: { assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'admin.html'] } },
  worker: { format: 'es' },
  preview: { headers: productionHeaders },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
