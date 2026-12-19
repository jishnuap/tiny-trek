import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'assets-src/textures'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Asset pipeline scripts run in Node.
    files: ['assets-src/scripts/**/*.mjs'],
    languageOptions: {
      globals: { Buffer: 'readonly', console: 'readonly', process: 'readonly' },
    },
  },
  {
    // The service worker (filled in by vite.config.ts).
    files: ['src/pwa/sw.js'],
    languageOptions: {
      globals: {
        __PRECACHE__: 'readonly',
        self: 'readonly',
        caches: 'readonly',
        crypto: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        URL: 'readonly',
      },
    },
  },
  prettier,
);
