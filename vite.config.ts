/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Dev-only: POST /__shot?name=round1/overview with a PNG data URL body saves it under
 * art/compare/. Used by the look-dev shot harness (src/render/shots.ts).
 */
function shotSaver(): Plugin {
  const root = resolve(import.meta.dirname, 'art/compare');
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

/**
 * Build-only: writes dist/sw.js, the offline worker (src/pwa/sw.js) with the list of files it
 * stores. Desktop-size textures stay out: the iPad never asks for them.
 */
function offlineWorker(): Plugin {
  let outDir = '';
  return {
    name: 'tiny-trek-offline',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files: Record<string, string> = {};
      for (const e of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
        if (!e.isFile()) continue;
        const file = resolve(e.parentPath, e.name);
        const path = relative(outDir, file).split(sep).join('/');
        if (path === 'sw.js' || path.startsWith('textures/2048/') || e.name.startsWith('.'))
          continue;
        files[path] = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
      }
      const worker = readFileSync(resolve(import.meta.dirname, 'src/pwa/sw.js'), 'utf8');
      const sorted = Object.fromEntries(Object.entries(files).sort());
      writeFileSync(
        resolve(outDir, 'sw.js'),
        worker.replace('__PRECACHE__', () => JSON.stringify(sorted)),
      );
    },
  };
}

export default defineConfig({
  // Relative base so the build works from a GitHub Pages project path.
  base: './',
  server: { host: true },
  plugins: [shotSaver(), offlineWorker()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
});
