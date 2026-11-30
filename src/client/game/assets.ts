/* global __ART__ */

import { WEAPON_IDS } from '../../shared/progress';
import { ARENA_LIST } from './arenas';

export const PLAYER_TEXTURES = {
  idle: 'player_idle',
  attack: 'player_attack',
  block: 'player_block',
  hurt: 'player_hurt',
} as const;

export type ImageAsset = {
  key: string;
  folder: 'fighters' | 'weapons' | 'arenas';
};

/** Every replaceable PNG. Each is loaded from `assets/<folder>/<key>.png`. */
export const IMAGE_ASSETS: readonly ImageAsset[] = [
  ...Object.values(PLAYER_TEXTURES).map((key): ImageAsset => ({
    key,
    folder: 'fighters',
  })),
  ...ARENA_LIST.map(({ enemy }): ImageAsset => ({
    key: enemy.texture,
    folder: 'fighters',
  })),
  ...WEAPON_IDS.map((key): ImageAsset => ({ key, folder: 'weapons' })),
  ...ARENA_LIST.map(({ texture }): ImageAsset => ({
    key: texture,
    folder: 'arenas',
  })),
];

const available = new Set(__ART__);

/** Whether this PNG existed when the game was built. */
export const hasArt = (folder: ImageAsset['folder'], key: string) =>
  available.has(`${folder}/${key}`);
