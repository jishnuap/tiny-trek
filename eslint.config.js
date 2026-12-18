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
  prettier,
);
