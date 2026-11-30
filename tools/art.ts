import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Most art is optional. Listing the files that exist at build time means the
 * game never requests a missing one.
 */
export const listArt = (projectRoot: string) =>
  ['fighters', 'weapons', 'arenas'].flatMap((folder) =>
    readdirSync(resolve(projectRoot, 'public/assets', folder))
      .filter((file) => file.endsWith('.png'))
      .map((file) => `${folder}/${file.slice(0, -'.png'.length)}`)
  );
