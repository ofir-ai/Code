import { readFileSync } from 'node:fs';
import { defineConfig, type HtmlTagDescriptor } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// @ts-expect-error plain JavaScript, shared with serve.mjs
import { attachRelay } from './relay.mjs';

// The picture of the Android app, also for the browser tab and for a phone that puts the page on its home screen.
const icon = `data:image/png;base64,${readFileSync(new URL('./android/icon.png', import.meta.url)).toString('base64')}`;
const icons = (): HtmlTagDescriptor[] => [
  { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '192x192', href: icon }, injectTo: 'head' },
  { tag: 'link', attrs: { rel: 'apple-touch-icon', sizes: '192x192', href: icon }, injectTo: 'head' },
];

// The production build is one self-contained index.html (scripts, styles and
// fonts inlined), so it runs from file:// or any static server with no network.
export default defineConfig({
  base: './',
  // The development server brings two players together just like serve.mjs does.
  plugins: [viteSingleFile(), { name: 'icons', transformIndexHtml: icons }, { name: 'relay', configureServer: (server) => void (server.httpServer && attachRelay(server.httpServer)) }],
  build: {
    outDir: 'release',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
  },
});
