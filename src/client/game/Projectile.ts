import type * as Phaser from 'phaser';
import type { WeaponId } from '../../shared/progress';
import { groundYAt } from './arenas';
import type { Fighter } from './Fighter';
import { BODY_HALF, WORLD } from './types';
import type { ArenaDef, Facing, RangedDef, WeaponDef } from './types';
import { WEAPONS, temperStyle } from './weapons';

const RELEASE_Y = 150;
const BODY_HEIGHT = 225;
const PICKUP_RANGE = 46;
const WIND_PUSH = 0.16;
const FALL_GRAVITY = 0.8;
/** Extra lift for each weapon in one throw, so they spread out. */
const VOLLEY_LIFT = 2.2;
/** Aims jumping throws down, so they do not fly over the target's head. */
const AIR_THROW_DROP = 5;
const EDGE = WORLD.margin + 25;

/**
 * A thrown weapon. It moves once per simulation tick, like the fighters, so it
 * hits the same way at any frame rate. It then lies on the floor to be reused.
 */
export class Projectile {
  state: 'flying' | 'falling' | 'landed' = 'flying';
  x: number;
  y: number;
  readonly weapon: WeaponDef;
  readonly weaponId: WeaponId;
  readonly tier: number;
  readonly power: number;
  readonly direction: Facing;

  private prevX: number;
  private prevY: number;
  private vx: number;
  private vy: number;
  private angle = 0;
  private prevAngle = 0;
  private readonly sprite: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    private readonly arena: ArenaDef,
    readonly owner: Fighter,
    readonly ranged: RangedDef,
    index: number
  ) {
    // Saved now, because the thrower may have lost this weapon before it lands.
    this.weapon = owner.weapon;
    this.weaponId = owner.weapon.id;
    this.tier = owner.tier;
    this.power = owner.power;
    this.direction = owner.facing;
    // Starts at the thrower's body, so it cannot skip over someone up close.
    this.x = this.prevX = owner.x;
    this.y = this.prevY = owner.y - RELEASE_Y;
    this.vx = this.direction * ranged.speed;
    this.vy =
      (owner.grounded ? 0 : AIR_THROW_DROP) - ranged.lift - index * VOLLEY_LIFT;

    const { art } = WEAPONS[this.weaponId];
    this.sprite = scene.add
      .image(this.x, this.y, this.weaponId)
      .setDepth(14)
      .setTint(...temperStyle(this.tier).tint);
    this.sprite.setScale(art.length / this.sprite.width);
    this.angle = this.prevAngle = this.flightAngle();
  }

  step(wind: number) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevAngle = this.angle;
    if (this.state === 'landed') return;

    if (this.state === 'flying') {
      this.vx += wind * WIND_PUSH;
      this.vy += this.ranged.gravity;
    } else {
      this.vy += FALL_GRAVITY;
    }
    this.x += this.vx;
    this.y += this.vy;
    this.angle =
      this.state === 'flying' && this.ranged.spin === 0
        ? this.flightAngle()
        : this.angle + this.direction * (this.ranged.spin || 9);

    // Bounces off the arena edge and drops where fighters can reach it.
    if (this.x < EDGE || this.x > WORLD.width - EDGE) {
      this.x = Math.min(WORLD.width - EDGE, Math.max(EDGE, this.x));
      this.vx *= -0.2;
      this.state = 'falling';
    }
    const floor = groundYAt(this.arena, this.x);
    if (this.y >= floor - 8) {
      this.y = floor - 8;
      this.state = 'landed';
      this.angle = this.prevAngle = this.direction === 1 ? 12 : 168;
      this.sprite.setDepth(8);
    }
  }

  /** Checks the whole path moved this tick, so a fast throw cannot pass through. */
  touches(target: Fighter) {
    if (this.state !== 'flying') return false;
    const left = Math.min(this.prevX, this.x) - BODY_HALF;
    const right = Math.max(this.prevX, this.x) + BODY_HALF;
    const ahead = (target.x - this.prevX) * this.direction > -BODY_HALF;
    return (
      ahead &&
      target.x >= left &&
      target.x <= right &&
      this.y <= target.y &&
      this.y >= target.y - BODY_HEIGHT
    );
  }

  /** Stops the weapon after it hits something, so it drops nearby. */
  drop() {
    this.state = 'falling';
    this.vx = -this.direction * 2.5;
    this.vy = -5;
  }

  canBeCollectedBy(fighter: Fighter) {
    return (
      this.state === 'landed' &&
      fighter.needsAmmo(this.weaponId) &&
      Math.abs(fighter.x - this.x) <= PICKUP_RANGE
    );
  }

  render(alpha: number) {
    const mix = (from: number, to: number) => from + (to - from) * alpha;
    this.sprite
      .setPosition(mix(this.prevX, this.x), mix(this.prevY, this.y))
      .setAngle(mix(this.prevAngle, this.angle));
  }

  destroy() {
    this.sprite.destroy();
  }

  private flightAngle() {
    return (Math.atan2(this.vy, this.vx) * 180) / Math.PI;
  }
}
