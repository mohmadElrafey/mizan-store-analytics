import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

// Vite and Vitest find "./content" without its extension, Node does not, and the functions run in Node.
// So they are compiled the way Vercel does it, file by file with the imports left as written, and started.
describe('the functions in plain Node', () => {
  const root = resolve(import.meta.dirname, '..');
  // Inside the project, where Node finds its "type": "module" and its packages.
  const folder = mkdtempSync(join(root, '.functions-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it('load and answer', { timeout: 60_000 }, () => {
    execFileSync('npx', ['tsc', '-p', 'tsconfig.server.json', '--noEmit', 'false', '--outDir', folder], { cwd: root });
    const script = `
      const load = async (name) => (await import(${JSON.stringify(folder)} + '/api/' + name + '.js')).default;
      const ask = async (name) => (await (await load(name)).fetch(new Request('https://mizan.example/api/' + name))).json();
      console.log(JSON.stringify([await ask('sample'), await ask('admin/session'), await ask('admin/sample')]));`;
    const env = { PATH: process.env.PATH, NODE_ENV: 'production' };
    const output = execFileSync('node', ['--input-type=module', '-e', script], { cwd: root, env, encoding: 'utf8' });
    expect(JSON.parse(output)).toEqual([{ version: 0, content: null }, { configured: false, signedIn: false }, { error: 'notConfigured' }]);
  });
});
