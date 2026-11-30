import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';
import { listArt } from './tools/art';

export default defineConfig({
  define: {
    __ART__: JSON.stringify(listArt(import.meta.dirname)),
    __HAS_SERVER__: 'true',
  },
  plugins: [
    devvit({
      client: {
        build: {
          chunkSizeWarningLimit: 2000,
        },
      },
    }),
  ],
});
