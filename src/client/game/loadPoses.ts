import * as Phaser from 'phaser';
import type { WeaponId } from '../../shared/progress';
import { hasArt } from './assets';
import { createPosePlaceholder } from './placeholders';
import { posesForStyles } from './poses';
import type { PoseStyle } from './types';
import { WEAPONS } from './weapons';

/** Pose textures currently in memory, or on their way. */
const loaded = new Set<string>();

const poseKeys = (character: string, weapons: readonly WeaponId[]) => {
  const styles = new Set<PoseStyle>();
  for (const id of weapons) {
    styles.add(WEAPONS[id].poseStyle);
    // Every thrown weapon uses the same throwing pose.
    if (WEAPONS[id].ranged) styles.add('thrown');
  }
  return posesForStyles([...styles]).map((name) => ({
    name,
    key: `${character}_${name}`,
  }));
};

/**
 * Frees the poses this bout does not need, so phones do not run out of memory.
 * Only call this before creating fighters, while no pose is on screen.
 */
export const releasePoses = (
  textures: Phaser.Textures.TextureManager,
  characters: readonly string[],
  weapons: readonly WeaponId[]
) => {
  const needed = new Set(
    characters.flatMap((character) =>
      poseKeys(character, weapons).map(({ key }) => key)
    )
  );
  for (const key of loaded) {
    if (needed.has(key)) continue;
    if (textures.exists(key)) textures.remove(key);
    loaded.delete(key);
  }
};

/**
 * Gets a character's extra poses ready for these weapons. PNGs load in the
 * background, and the fighter uses its main art until they arrive. Placeholders
 * are only drawn when the main art is also a placeholder, so styles never mix.
 */
export const loadPoses = (
  scene: Phaser.Scene,
  character: string,
  mainTexture: string,
  weapons: readonly WeaponId[]
) => {
  const { textures, load } = scene;
  const usesPlaceholder =
    textures.get(mainTexture) instanceof Phaser.Textures.CanvasTexture;

  for (const { name, key } of poseKeys(character, weapons)) {
    // Player block and hurt are main art, so they are never released.
    if (textures.exists(key)) continue;
    loaded.add(key);
    if (hasArt('fighters', key))
      load.image(key, `../assets/fighters/${key}.png`);
    else if (usesPlaceholder) createPosePlaceholder(textures, character, name);
  }
  if (load.list.size > 0 && !load.isLoading()) load.start();
};
