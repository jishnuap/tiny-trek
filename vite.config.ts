/// <reference types="vitest/config" />
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Dev-only: POST /__shot?name=round1/overview with a PNG data URL body saves it under
 * art/compare/. Used by the look-dev shot harness (src/render/shots.ts).
 */
function shotSaver(): Plugin {
  const root = resolve(__dirname, 'art/compare');
  return {
    name: 'tiny-trek-shot-saver',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__shot', (req, res) => {
        const url = new URL(req.url ?? '', 'http://x');
        const name = (url.searchParams.get('name') ?? 'shot').replace(/[^a-z0-9/_-]/gi, '');
        const file = resolve(root, `${name}.png`);
        if (!file.startsWith(root) || req.method !== 'POST') {
          res.statusCode = 400;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const body = Buffer.concat(chunks).toString();
          const b64 = body.slice(body.indexOf(',') + 1);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, Buffer.from(b64, 'base64'));
          res.end(file);
        });
      });
    },
  };
}

export default defineConfig({
  // Relative base so the build works from a GitHub Pages project path.
  base: './',
  server: { host: true },
  plugins: [shotSaver()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
});
