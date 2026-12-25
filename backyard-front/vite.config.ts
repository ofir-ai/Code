import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// @ts-expect-error plain JavaScript, shared with serve.mjs
import { attachRelay } from './relay.mjs';

// The production build is one self-contained index.html (scripts, styles and
// fonts inlined), so it runs from file:// or any static server with no network.
export default defineConfig({
  base: './',
  // The development server brings two players together just like serve.mjs does.
  plugins: [viteSingleFile(), { name: 'relay', configureServer: (server) => void (server.httpServer && attachRelay(server.httpServer)) }],
  build: {
    outDir: 'release',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
  },
});
