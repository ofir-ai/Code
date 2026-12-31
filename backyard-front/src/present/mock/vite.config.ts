import { defineConfig } from 'vite';

/**
 * Dev server for presentation work and browser checks: same app, but without
 * live reload, so edits elsewhere cannot restart a running check.
 * npx vite --config src/present/mock/vite.config.ts
 */
export default defineConfig({
  root: new URL('../../..', import.meta.url).pathname,
  server: { port: 5182, strictPort: true, hmr: false },
  cacheDir: 'node_modules/.vite-present',
});
