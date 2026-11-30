import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

// Most art is optional. Listing the files that exist at build time means the
// game never requests a missing one.
const art = ['fighters', 'weapons', 'arenas'].flatMap((folder) =>
  readdirSync(resolve(import.meta.dirname, 'public/assets', folder))
    .filter((file) => file.endsWith('.png'))
    .map((file) => `${folder}/${file.slice(0, -'.png'.length)}`)
);

export default defineConfig({
  define: { __ART__: JSON.stringify(art) },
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
