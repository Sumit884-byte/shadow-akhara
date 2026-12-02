import * as Phaser from 'phaser';
import { BootScene } from './BootScene';
import { CombatScene } from './CombatScene';
import { GameUi } from './GameUi';
import { InputController } from './InputController';
import { MusicPlayer } from './MusicPlayer';
import { ProgressStore } from './ProgressStore';
import { SurvivorStore } from './SurvivorStore';

export const createGame = (parent: HTMLElement, uiRoot: HTMLElement) => {
  const store = new ProgressStore();
  const survivors = new SurvivorStore();
  const input = new InputController();
  const music = new MusicPlayer();
  const ui = new GameUi(uiRoot, input, music);

  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#2a1440',
    scale: {
      // Fills the web view. CombatScene zooms its camera to fit the fight.
      mode: Phaser.Scale.RESIZE,
      width: '100%',
      height: '100%',
    },
    // The HTML overlay handles all input.
    input: { keyboard: false, mouse: false, touch: false },
    // MusicPlayer plays the music.
    audio: { noAudio: true },
    // Phaser's multi-texture shader compares an interpolated float exactly, which
    // cuts pieces out of sprites on some renderers. One texture per batch is safe.
    render: { maxTextures: 1 },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
    scene: [
      new BootScene(store),
      new CombatScene({ store, survivors, input, music, ui }),
    ],
  });
};
