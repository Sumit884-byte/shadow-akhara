import type * as Phaser from 'phaser';
import { groundYAt } from './arenas';
import { ARROW_FLIGHT, doArrowsLand } from './arrows';
import { BODY_HALF, WORLD } from './types';
import type { ArenaDef } from './types';

/** Close enough together that every wave visibly reaches both fighters. */
const SPACING = 64;
const SPEED_X = 9;
const SPEED_Y = 36;
const ANGLE = (Math.atan2(SPEED_Y, SPEED_X) * 180) / Math.PI;
const STUCK_TICKS = 70;
const FADE_TICKS = 20;

type Arrow = {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  /** Ticks since it landed. Negative while it is in the air. */
  age: number;
  prevAge: number;
};

/** Draws the arrows. Each wave reaches the ground on the tick that it hits. */
export class ArrowShower {
  private arrows: Arrow[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly arena: ArenaDef
  ) {}

  /** Called on every tick, so arrows hold still while the action is frozen. */
  snapshot() {
    for (const arrow of this.arrows) arrow.prevAge = arrow.age;
  }

  /** Keeps arrows already in the air moving. */
  step() {
    this.arrows = this.arrows.filter((arrow) => {
      arrow.age++;
      if (arrow.age === 0) arrow.sprite.setDepth(8);
      if (arrow.age < STUCK_TICKS) return true;
      arrow.sprite.destroy();
      return false;
    });
  }

  launch(tick: number) {
    if (!doArrowsLand(tick + ARROW_FLIGHT)) return;
    for (let slot = SPACING / 2; slot < WORLD.width; slot += SPACING) {
      const x = slot + (Math.random() - 0.5) * 24;
      const sprite = this.scene.add
        .image(x, WORLD.top - 100, 'fx_arrow')
        .setOrigin(0.9, 0.5)
        .setAngle(ANGLE)
        .setDepth(14);
      const y = groundYAt(this.arena, x) + 6;
      const age = -ARROW_FLIGHT;
      this.arrows.push({ sprite, x, y, age, prevAge: age });
    }
  }

  /** Removes the arrows that just landed where a fighter is standing. */
  stopAt(x: number) {
    this.arrows = this.arrows.filter((arrow) => {
      if (arrow.age !== 0 || Math.abs(arrow.x - x) > BODY_HALF) return true;
      arrow.sprite.destroy();
      return false;
    });
  }

  render(alpha: number) {
    for (const { sprite, x, y, age, prevAge } of this.arrows) {
      const flight = Math.min(0, prevAge + (age - prevAge) * alpha);
      sprite
        .setPosition(x + flight * SPEED_X, y + flight * SPEED_Y)
        .setAlpha(Math.min(1, (STUCK_TICKS - age) / FADE_TICKS));
    }
  }
}
