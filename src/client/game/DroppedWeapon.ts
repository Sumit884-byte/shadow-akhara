import type * as Phaser from 'phaser';
import type { WeaponId } from '../../shared/progress';
import { groundYAt, slopeAt } from './arenas';
import { WORLD } from './types';
import type { ArenaDef, Facing } from './types';
import { WEAPONS, temperStyle } from './weapons';

const SNATCH_RANGE = 95;

/** A weapon knocked loose. Arcade physics flies it, then it sticks in the floor. */
export class DroppedWeapon {
  embedded = false;
  private slideSpeed = 0;
  private readonly sprite: Phaser.Physics.Arcade.Image;
  private ring: Phaser.GameObjects.Ellipse | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly arena: ArenaDef,
    readonly weaponId: WeaponId,
    readonly tier: number,
    readonly ammo: number,
    origin: { x: number; y: number },
    direction: Facing
  ) {
    this.sprite = scene.physics.add
      .image(origin.x, origin.y, weaponId)
      .setDepth(12)
      .setTint(...temperStyle(tier).tint);
    this.sprite
      .setScale(WEAPONS[weaponId].art.length / this.sprite.width)
      .setVelocity(direction * 190, -720)
      .setGravityY(1500)
      .setAngularVelocity(direction * 820);
  }

  get x() {
    return this.sprite.x;
  }

  canBeSnatchedFrom(x: number) {
    return this.embedded && Math.abs(this.x - x) <= SNATCH_RANGE;
  }

  step() {
    const { sprite, arena } = this;
    const min = WORLD.margin + 30;
    const max = WORLD.width - min;
    if (!this.embedded) {
      const velocity = sprite.body?.velocity;
      if (!velocity) return;
      if (sprite.x < min) sprite.setX(min).setVelocityX(Math.abs(velocity.x));
      if (sprite.x > max) sprite.setX(max).setVelocityX(-Math.abs(velocity.x));
      if (velocity.y > 0 && sprite.y >= groundYAt(arena, sprite.x) - 12)
        this.embed();
      return;
    }
    // On the bridge, a fallen weapon slides downhill and then settles.
    this.slideSpeed = (this.slideSpeed + slopeAt(arena, sprite.x) * 0.5) * 0.93;
    if (sprite.x <= min || sprite.x >= max) this.slideSpeed *= 0.2;
    const x = Math.min(max, Math.max(min, sprite.x + this.slideSpeed));
    const y = groundYAt(arena, x);
    sprite.setPosition(x, y + 8);
    this.ring?.setPosition(x, y);
  }

  destroy() {
    if (this.ring) this.scene.tweens.killTweensOf(this.ring);
    this.ring?.destroy();
    this.sprite.destroy();
  }

  private embed() {
    this.embedded = true;
    const y = groundYAt(this.arena, this.x);
    // The tip goes into the floor and the handle points up.
    this.sprite
      .disableBody(false, false)
      .setOrigin(0.94, 0.5)
      .setAngle(74)
      .setPosition(this.x, y + 8);
    this.ring = this.scene.add
      .ellipse(this.x, y, 110, 30, 0xffd23f, 0.22)
      .setStrokeStyle(5, 0xffd23f, 1)
      .setDepth(8);
    this.scene.tweens.add({
      targets: this.ring,
      scale: 1.35,
      alpha: 0.45,
      duration: 480,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
