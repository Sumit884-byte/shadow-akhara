import * as Phaser from 'phaser';
import { IMAGE_ASSETS, hasArt } from './assets';
import { createEffectTextures, createPlaceholder } from './placeholders';
import type { ProgressStore } from './ProgressStore';

export class BootScene extends Phaser.Scene {
  constructor(private readonly store: ProgressStore) {
    super('BootScene');
  }

  preload() {
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      const asset = IMAGE_ASSETS.find(({ key }) => key === file.key);
      if (asset) createPlaceholder(this.textures, asset);
    });

    // Missing art is never requested, so the game starts faster.
    for (const { key, folder } of IMAGE_ASSETS)
      if (hasArt(folder, key))
        this.load.image(key, `../assets/${folder}/${key}.png`);
  }

  create() {
    createEffectTextures(this.textures);
    // Covers missing files, and any file that downloads but is not a valid image.
    for (const asset of IMAGE_ASSETS) createPlaceholder(this.textures, asset);

    void this.store.load().finally(() => this.scene.start('CombatScene'));
  }
}
