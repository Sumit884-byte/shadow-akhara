import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { listArt } from './tools/art';

const fromRoot = (path: string) => resolve(import.meta.dirname, path);

/** Builds the web version, which is a static site that runs outside Reddit. */
export default defineConfig({
  root: fromRoot('src/client'),
  publicDir: fromRoot('public'),
  define: {
    __ART__: JSON.stringify(listArt(import.meta.dirname)),
    __HAS_SERVER__: 'false',
  },
  resolve: {
    alias: { '@devvit/web/client': fromRoot('src/client/web/devvit.ts') },
  },
  build: {
    outDir: fromRoot('dist-web'),
    emptyOutDir: true,
    assetsDir: 'build',
    chunkSizeWarningLimit: 2000,
    // v2 (Unity) opens at / and the Phaser game stays at /game.html.
    rollupOptions: { input: [fromRoot('src/client/unity.html'), fromRoot('src/client/game.html')] },
  },
});
