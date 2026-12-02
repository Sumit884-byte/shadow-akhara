import * as Phaser from 'phaser';
import type { WeaponId } from '../../shared/progress';
import { groundYAt, slopeAt } from './arenas';
import type { PLAYER_TEXTURES } from './assets';
import type { StrikeResult } from './combat';
import { POSES, poseChoices, poseHand } from './poses';
import type { PoseName } from './poses';
import { BODY_HALF, FIGHTER_HEIGHT, MAX_GRIP, WORLD } from './types';
import type {
  ArenaDef,
  AttackKind,
  Facing,
  FighterState,
  HandPose,
  HandTechnique,
  Intent,
  Move,
  WeaponDef,
  Wind,
} from './types';
import {
  HAND_MOVES,
  THROW_MOVE,
  THROW_REACH,
  WEAPONS,
  temperStyle,
} from './weapons';

const GRAVITY = 0.85;
const JUMP_SPEED = 17;
const WALL_KICK_REACH = 46;
const WALL_KICK_POSE_TICKS = 16;
const DASH_TICKS = 11;
const DASH_COOLDOWN = 26;
const BUFFER_TICKS = 9;
const GRIP_REGEN_DELAY = 100;
const GRIP_REGEN = 0.22;
const PARRY_COOLDOWN = 26;
const MAX_COMBO_TAKEN = 6;

type FighterTextures = Record<keyof typeof PLAYER_TEXTURES, string>;
type BufferedAction = 'jump' | 'light' | 'heavy' | 'grab';

type Attack = {
  id: number;
  kind: AttackKind;
  move: Move;
  reach: number;
  technique: HandTechnique | null;
  ranged: boolean;
  startup: number;
  lunge: number;
  nextHit: number;
  connected: boolean;
};

export type StepContext = {
  arena: ArenaDef;
  wind: Wind;
  foeX: number;
  /** False when a grab can only be meant for a weapon on the floor. */
  allowThrow: boolean;
};

export type FighterOptions = {
  x: number;
  facing: Facing;
  health: number;
  power: number;
  /** Prefix of this fighter's optional pose art. */
  character: string;
  textures: FighterTextures;
  weaponId: WeaponId;
  tier: number;
};

/** Where the hand goes when only the main art is available. */
const HAND = {
  idle: [34, -135],
  windup: [2, -164],
  active: [77, -130],
  recovery: [60, -104],
  block: [40, -150],
  hurt: [10, -100],
} as const;

/** Lying art is centred, so this moves it back to where the fall ended. */
const KO_SHIFT = -50;

const toFacing = (value: number): Facing => (value < 0 ? -1 : 1);

export class Fighter {
  x: number;
  y = 0;
  vx = 0;
  vy = 0;
  prevX: number;
  prevY = 0;
  facing: Facing;
  grounded = true;
  state: FighterState = 'IDLE';
  stateTicks = 0;
  health: number;
  grip = MAX_GRIP;
  weapon: WeaponDef;
  tier: number;
  attackId = 0;
  /** Throws left, not counting the weapon in hand. */
  ammo = 0;
  /** How many weapons left the hand on this tick. */
  released = 0;
  /** True while sliding after a missed heavy in the mud. */
  slipping = false;
  wallKicked = false;
  invulnerable = 0;
  /** Stops one knockback from triggering the same hazard repeatedly. */
  hazardCooldown = 0;
  scorchTicks = 0;
  readonly maxHealth: number;
  readonly power: number;

  private attack: Attack | null = null;
  private stateDuration = 0;
  private buffered: { action: BufferedAction; ticks: number } | null = null;
  private intent: Intent | null = null;
  private blockStun = 0;
  private parryTicks = 0;
  private parryCooldown = 0;
  private dashCooldown = 0;
  private sinceGripLoss = GRIP_REGEN_DELAY;
  private chainCount = 0;
  private comboTaken = 0;
  private flashTicks = 0;
  private wallKickTicks = 0;

  private readonly scene: Phaser.Scene;
  private readonly character: string;
  private readonly textures: FighterTextures;
  private readonly root: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly weaponSprite: Phaser.GameObjects.Image;
  private readonly weaponGlow: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private hand: HandPose;
  private prevHand: HandPose;

  constructor(scene: Phaser.Scene, arena: ArenaDef, options: FighterOptions) {
    this.x = this.prevX = options.x;
    this.y = this.prevY = groundYAt(arena, options.x);
    this.facing = options.facing;
    this.health = this.maxHealth = options.health;
    this.power = options.power;
    this.scene = scene;
    this.character = options.character;
    this.textures = options.textures;
    this.weapon = WEAPONS[options.weaponId];
    this.tier = options.tier;
    this.hand = this.targetHand();
    this.prevHand = this.hand;

    this.shadow = scene.add
      .ellipse(this.x, this.y, 120, 20, 0x1b0f2b, 0.35)
      .setDepth(9);
    this.sprite = scene.add.image(0, 0, this.textures.idle);
    this.weaponGlow = scene.add
      .image(0, 0, this.weapon.id)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.weaponSprite = scene.add.image(0, 0, this.weapon.id);
    this.root = scene.add
      .container(this.x, this.y, [
        this.sprite,
        this.weaponGlow,
        this.weaponSprite,
      ])
      .setDepth(10);
    this.fitSprite();
    this.equip(this.weapon.id, this.tier);
  }

  // --------------------------------------------------------------- Queries

  get canAct() {
    return (
      this.state === 'IDLE' ||
      this.state === 'MOVE' ||
      (this.state === 'BLOCK' && this.blockStun === 0)
    );
  }

  get attackKind() {
    return this.attack?.kind ?? null;
  }

  get startupLeft() {
    if (this.state !== 'WINDUP' || !this.attack) return 0;
    return Math.max(0, this.attack.startup - this.stateTicks);
  }

  get isParrying() {
    return this.state === 'BLOCK' && this.parryTicks > 0;
  }

  /** How long the guard has been up. Attacking or being hit resets it. */
  get guardTicks() {
    return this.state === 'BLOCK' ? this.stateTicks : 0;
  }

  get isKnockedBack() {
    return this.state === 'HURT' || this.state === 'STAGGER';
  }

  get isThrowingWeapon() {
    return this.attack?.ranged ?? false;
  }

  /** Whether a spare of this weapon could be picked up right now. */
  needsAmmo(weaponId: WeaponId) {
    const { ranged } = this.weapon;
    return (
      ranged !== undefined &&
      this.weapon.id === weaponId &&
      this.ammo < ranged.ammo &&
      this.grounded &&
      (this.canAct || this.state === 'DASH')
    );
  }

  get wantsGrab() {
    return this.canAct && this.buffered?.action === 'grab';
  }

  /** The strike that can land on this tick, if any. */
  get liveStrike(): { kind: AttackKind; move: Move; reach: number } | null {
    const { attack } = this;
    if (this.state !== 'ACTIVE' || !attack || attack.ranged) return null;
    if (this.hitIndex(attack) < attack.nextHit) return null;
    return { kind: attack.kind, move: attack.move, reach: attack.reach };
  }

  // --------------------------------------------------------------- Actions

  /** Without an ammo count, the weapon starts with all of its throws. */
  equip(weaponId: WeaponId, tier: number, ammo?: number) {
    this.weapon = WEAPONS[weaponId];
    this.ammo = ammo ?? this.weapon.ranged?.ammo ?? 0;
    this.tier = tier;
    this.buffered = null;
    const { art } = this.weapon;
    const style = temperStyle(tier);
    for (const image of [this.weaponSprite, this.weaponGlow]) {
      image.setTexture(weaponId).setOrigin(art.gripX, art.gripY);
      image.setScale(art.length / image.width);
    }
    this.weaponSprite.setTint(...style.tint);
    this.weaponGlow.setVisible(style.glow !== null);
    if (style.glow !== null) {
      this.weaponGlow.setTint(style.glow).setTintMode(Phaser.TintModes.FILL);
      this.weaponGlow.scaleY *= 1.5;
    }
  }

  /** Drops to bare hands and returns the weapon that was lost. */
  disarm(): { weaponId: WeaponId; tier: number; ammo: number } {
    const { weapon, tier, ammo } = this;
    const lost = { weaponId: weapon.id, tier, ammo };
    this.equip('unarmed', 1);
    this.grip = MAX_GRIP * 0.65;
    this.stagger(42);
    return lost;
  }

  breakPosture() {
    this.grip = MAX_GRIP;
    this.stagger(54);
  }

  drainGrip(amount: number) {
    this.grip = Math.max(0, this.grip - amount);
    this.sinceGripLoss = 0;
  }

  stagger(ticks: number) {
    if (this.state === 'KO') return;
    this.setState('STAGGER', ticks);
  }

  extendStun(ticks: number) {
    if (this.isKnockedBack) this.stateDuration += ticks;
  }

  markConnected() {
    const { attack } = this;
    if (!attack) return;
    attack.connected = true;
    attack.nextHit = this.hitIndex(attack) + 1;
  }

  parriedBy(parry: WeaponDef, direction: Facing) {
    this.drainGrip(parry.parryGrip);
    this.stagger(this.weapon.parriedStagger);
    this.vx = direction * 5;
  }

  receive(result: StrikeResult, direction: Facing) {
    this.health = Math.max(0, this.health - result.damage);
    this.drainGrip(result.grip);
    this.vx = direction * result.knockback;

    if (result.outcome === 'block') {
      this.blockStun = result.stun;
      return;
    }
    this.flashTicks = 5;
    this.slipping = false;
    if (result.outcome === 'crush') {
      this.stagger(result.stun);
      return;
    }
    this.comboTaken = this.isKnockedBack ? this.comboTaken + 1 : 1;
    this.setState('HURT', result.stun);
    if (!this.grounded) this.vy = -6;
    if (this.comboTaken >= MAX_COMBO_TAKEN) {
      // Ends long combos, so nobody is stuck in the corner forever.
      this.comboTaken = 0;
      this.invulnerable = result.stun + 24;
      this.vx = direction * 13;
    }
  }

  knockOut() {
    this.health = 0;
    this.setState('KO');
  }

  // ------------------------------------------------------------ Simulation

  /** Remembers the current pose so drawing can blend towards the next one. */
  snapshot() {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevHand = this.hand;
  }

  readIntent(intent: Intent) {
    this.intent = intent;
    if (this.buffered && --this.buffered.ticks <= 0) this.buffered = null;
    const action: BufferedAction | null = intent.grab
      ? 'grab'
      : intent.heavy
        ? 'heavy'
        : intent.light
          ? 'light'
          : intent.jump
            ? 'jump'
            : null;
    if (action) this.buffered = { action, ticks: BUFFER_TICKS };
  }

  step(context: StepContext) {
    this.stateTicks++;
    this.wallKicked = false;
    this.released = 0;
    this.tickTimers();
    this.updateState(context);
    this.updatePhysics(context);
    this.updateHand();
  }

  /** Keeps the fighter in the arena and, when grounded, on the floor. */
  settle(arena: ArenaDef) {
    const { margin, width } = WORLD;
    this.x = Phaser.Math.Clamp(this.x, margin, width - margin);
    if (this.grounded) this.y = groundYAt(arena, this.x);
  }

  private tickTimers() {
    const down = (value: number) => Math.max(0, value - 1);
    this.invulnerable = down(this.invulnerable);
    this.hazardCooldown = down(this.hazardCooldown);
    this.blockStun = down(this.blockStun);
    this.parryTicks = down(this.parryTicks);
    this.parryCooldown = down(this.parryCooldown);
    this.dashCooldown = down(this.dashCooldown);
    this.flashTicks = down(this.flashTicks);
    this.wallKickTicks = down(this.wallKickTicks);
    this.sinceGripLoss++;
    if (this.sinceGripLoss > GRIP_REGEN_DELAY && this.state !== 'KO')
      this.grip = Math.min(MAX_GRIP, this.grip + GRIP_REGEN);
  }

  private updateState(context: StepContext) {
    switch (this.state) {
      case 'WINDUP':
        if (this.attack && this.stateTicks >= this.attack.startup) {
          this.setState('ACTIVE');
          this.vx += this.facing * this.attack.lunge;
          if (this.attack.ranged) this.release();
        }
        break;
      case 'ACTIVE':
        if (this.attack && this.stateTicks >= this.attack.move.active)
          this.beginRecovery(this.attack, context.arena);
        break;
      case 'RECOVERY':
        if (this.canChain()) this.beginBufferedAttack(context);
        else if (this.stateTicks >= this.stateDuration)
          this.becomeFree(context);
        break;
      case 'DASH':
      case 'HURT':
      case 'STAGGER':
        if (this.stateTicks >= this.stateDuration) this.becomeFree(context);
        break;
      case 'IDLE':
      case 'MOVE':
      case 'BLOCK':
        this.updateFree(context);
        break;
      case 'KO':
        break;
    }
  }

  private becomeFree(context: StepContext) {
    this.setState('IDLE');
    this.chainCount = 0;
    this.comboTaken = 0;
    this.updateFree(context);
  }

  private updateFree(context: StepContext) {
    if (!this.canAct) return;
    if (this.grounded && context.foeX !== this.x)
      this.facing = toFacing(context.foeX - this.x);

    if (this.buffered?.action === 'jump' && this.tryJump(context.arena)) return;
    if (this.beginBufferedAttack(context)) return;

    const { intent } = this;
    if (!intent) return;
    if (this.grounded && intent.dash !== 0 && this.dashCooldown === 0) {
      this.setState('DASH', DASH_TICKS);
      this.dashCooldown = DASH_COOLDOWN;
      this.vx = intent.dash * (this.weapon.moveSpeed + 8);
      return;
    }
    if (this.grounded && intent.block) {
      if (this.state !== 'BLOCK') {
        this.setState('BLOCK');
        if (this.parryCooldown === 0) {
          this.parryTicks = this.weapon.parryWindow;
          this.parryCooldown = PARRY_COOLDOWN;
        }
      }
      return;
    }
    const next = intent.move === 0 ? 'IDLE' : 'MOVE';
    if (this.state !== next) this.setState(next);
  }

  private tryJump(arena: ArenaDef) {
    if (this.grounded) {
      this.vy = -JUMP_SPEED;
      this.grounded = false;
      this.buffered = null;
      this.setState('IDLE');
      return true;
    }
    const walls = [WORLD.margin, WORLD.width - WORLD.margin, ...arena.pillars];
    const wall = walls.find((x) => Math.abs(this.x - x) < WALL_KICK_REACH);
    if (wall === undefined) return false;

    let away = this.vx > 0 ? -1 : 1;
    if (wall === WORLD.margin) away = 1;
    else if (wall === WORLD.width - WORLD.margin) away = -1;
    this.vx = away * 10;
    this.vy = -JUMP_SPEED * 0.9;
    this.buffered = null;
    this.wallKicked = true;
    this.wallKickTicks = WALL_KICK_POSE_TICKS;
    return true;
  }

  private beginBufferedAttack({ wind, allowThrow }: StepContext) {
    const action = this.buffered?.action;
    if (action === 'grab') {
      if (!this.grounded || !allowThrow) return false;
      this.beginAttack(
        { kind: 'throw', move: THROW_MOVE, reach: THROW_REACH },
        wind
      );
      return true;
    }
    if (action !== 'light' && action !== 'heavy') return false;
    const { ranged } = this.weapon;
    if (action === 'heavy' && ranged && this.ammo > 0) {
      this.beginAttack(
        { kind: 'heavy', move: ranged.move, reach: 0, ranged: true },
        wind
      );
      return true;
    }
    const technique = this.chooseTechnique(action);
    const { move, reach } = technique
      ? HAND_MOVES[technique]
      : { move: this.weapon[action], reach: this.weapon.reach };
    this.beginAttack({ kind: action, move, reach, technique }, wind);
    return true;
  }

  private release() {
    this.released = Math.min(this.weapon.ranged?.volley ?? 0, this.ammo);
    this.ammo -= this.released;
  }

  /** Bare hands only. Null means the basic jab or roundhouse. */
  private chooseTechnique(action: 'light' | 'heavy'): HandTechnique | null {
    if (this.weapon.id !== 'unarmed') return null;
    if (!this.grounded) return 'flyingknee';
    if (action === 'light') {
      // Light strikes chain as jab, cross, elbow.
      if (this.chainCount === 1) return 'cross';
      return this.chainCount === 2 ? 'elbow' : null;
    }
    const towards = (this.intent?.move ?? 0) * this.facing;
    if (towards > 0) return 'knee';
    return towards < 0 ? 'pushkick' : null;
  }

  private beginAttack(
    {
      kind,
      move,
      reach,
      technique = null,
      ranged = false,
    }: Pick<Attack, 'kind' | 'move' | 'reach'> &
      Partial<Pick<Attack, 'technique' | 'ranged'>>,
    wind: Wind
  ) {
    let { startup, lunge } = move;
    if (kind === 'heavy' && wind.active !== 0) {
      const tailwind = wind.active === this.facing;
      startup += tailwind ? -4 : 5;
      lunge *= tailwind ? 1.9 : 0.3;
    }
    this.attack = {
      id: ++this.attackId,
      kind,
      move,
      reach,
      technique,
      ranged,
      startup: Math.max(3, startup),
      lunge,
      nextHit: 0,
      // A throw is not a miss just because it has not landed yet.
      connected: ranged,
    };
    this.chainCount++;
    this.buffered = null;
    this.slipping = false;
    this.state = 'WINDUP';
    this.stateTicks = 0;
  }

  private beginRecovery(attack: Attack, arena: ArenaDef) {
    const whiffed = !attack.connected;
    let duration = attack.move.recovery + (whiffed ? attack.move.whiff : 0);
    if (
      whiffed &&
      attack.kind === 'heavy' &&
      arena.whiffSlide > 0 &&
      this.grounded
    ) {
      this.slipping = true;
      this.vx = this.facing * arena.whiffSlide;
      duration += 12;
    }
    this.setState('RECOVERY', duration);
  }

  private canChain() {
    const action = this.buffered?.action;
    return (
      this.attack?.connected === true &&
      this.attack.kind === 'light' &&
      (action === 'light' || action === 'heavy') &&
      this.chainCount < this.weapon.chain &&
      this.stateTicks >= 3
    );
  }

  private hitIndex({ move }: Attack) {
    const spacing = Math.max(1, Math.floor(move.active / move.hits));
    return Math.min(move.hits - 1, Math.floor(this.stateTicks / spacing));
  }

  private setState(state: FighterState, duration = 0) {
    this.state = state;
    this.stateTicks = 0;
    this.stateDuration = duration;
    if (state !== 'BLOCK') this.parryTicks = this.blockStun = 0;
    if (state !== 'RECOVERY') this.slipping = false;
    if (state !== 'ACTIVE' && state !== 'RECOVERY') this.attack = null;
  }

  private updatePhysics({ arena, wind }: StepContext) {
    const move = this.intent?.move ?? 0;
    const free = this.state === 'IDLE' || this.state === 'MOVE';
    const target = move * this.weapon.moveSpeed;

    if (!this.grounded) {
      if (free) this.vx += (target - this.vx) * 0.07;
      this.vx += wind.active * 0.42;
      this.vy += GRAVITY;
      this.y += this.vy;
    } else if (free) {
      this.vx += (target - this.vx) * arena.traction;
    } else if (this.state !== 'DASH') {
      const drag = this.slipping ? arena.drag * 0.6 : arena.drag;
      this.vx *= 1 - drag;
      if (this.isKnockedBack) this.vx += slopeAt(arena, this.x) * 0.9;
    }
    this.x += this.vx;

    if (!this.grounded && this.vy > 0 && this.y >= groundYAt(arena, this.x)) {
      this.grounded = true;
      this.vy = 0;
    }
    this.settle(arena);
  }

  private hasPose(name: PoseName) {
    return this.scene.textures.exists(`${this.character}_${name}`);
  }

  /** The best drawn pose for this moment, or null to use the main art. */
  private currentPose(): PoseName | null {
    const choices = poseChoices({
      state: this.state,
      stateTicks: this.stateTicks,
      attackKind: this.attackKind,
      technique: this.attack?.technique ?? null,
      ranged: this.isThrowingWeapon,
      style: this.weapon.poseStyle,
      grounded: this.grounded,
      wallKicking: this.wallKickTicks > 0,
      movingForward: this.vx * this.facing > 0,
    });
    return choices.find((name) => this.hasPose(name)) ?? null;
  }

  private targetHand(): HandPose {
    const hand = this.mainArtHand();
    const name = this.currentPose();
    if (!name) return hand;
    const [x, handY] = poseHand(name);
    const handX = name === 'ko' ? x + KO_SHIFT : x;
    const usesPoseAngle = this.state === 'ACTIVE' || name === 'ko';
    const angle = (usesPoseAngle ? POSES[name].angle : null) ?? hand.angle;
    return { handX, handY, angle };
  }

  private mainArtHand(): HandPose {
    const { socket } = this.weapon;
    const pose = (
      [handX, handY]: readonly [number, number],
      angle: number
    ): HandPose => ({ handX, handY, angle });
    switch (this.state) {
      case 'WINDUP':
        return pose(HAND.windup, socket.windup);
      case 'ACTIVE':
        return pose(HAND.active, socket.active);
      case 'RECOVERY':
        return pose(HAND.recovery, socket.recovery);
      case 'BLOCK':
        return pose(HAND.block, socket.block);
      case 'HURT':
      case 'STAGGER':
      case 'KO':
        return pose(HAND.hurt, 65);
      default:
        return pose(HAND.idle, socket.idle);
    }
  }

  updateHand() {
    const target = this.targetHand();
    const turn = this.state === 'ACTIVE' ? 0.55 : 0.3;
    // Drawn poses change at once, so the weapon has to keep up with the hand.
    const speed = this.currentPose() ? 0.75 : turn;
    const { hand } = this;
    this.hand = {
      handX: hand.handX + (target.handX - hand.handX) * speed,
      handY: hand.handY + (target.handY - hand.handY) * speed,
      angle: hand.angle + (target.angle - hand.angle) * turn,
    };
  }

  // --------------------------------------------------------------- Drawing

  /** Draws between the last two ticks, so motion is smooth above 60 Hz. */
  render(alpha: number, time: number, arena: ArenaDef) {
    const mix = (from: number, to: number) => from + (to - from) * alpha;
    const x = mix(this.prevX, this.x);
    const y = mix(this.prevY, this.y);
    this.root.setPosition(x, y).setScale(this.facing, 1);
    const floor = groundYAt(arena, x);
    const height = Phaser.Math.Clamp((floor - y) / 300, 0, 0.7);
    this.shadow.setPosition(x, floor + 2).setScale(1 - height);

    const pose = this.currentPose();
    const knockedOut = this.state === 'KO';
    this.root.setRotation(
      knockedOut && pose !== 'ko'
        ? -this.facing * Math.min(1.45, this.stateTicks * 0.07)
        : 0
    );
    const blinking = this.invulnerable > 0 && Math.floor(time / 60) % 2 === 0;
    this.root.setAlpha(blinking && !knockedOut ? 0.55 : 1);

    this.renderBody(time, pose);
    // After a throw, the hand stays empty until the fighter draws another.
    const justThrown = this.isThrowingWeapon && this.state !== 'WINDUP';
    const showWeapon = !justThrown && !this.hidesGlove(pose);
    this.weaponSprite.setVisible(showWeapon);
    const handX = mix(this.prevHand.handX, this.hand.handX);
    const handY = mix(this.prevHand.handY, this.hand.handY);
    const angle = mix(this.prevHand.angle, this.hand.angle);
    for (const image of [this.weaponSprite, this.weaponGlow])
      image.setPosition(handX, handY).setAngle(angle);
    const { glow, glowAlpha } = temperStyle(this.tier);
    this.weaponGlow
      .setVisible(showWeapon && glow !== null)
      .setAlpha(glowAlpha * (0.8 + 0.2 * Math.sin(time / 140)));
  }

  /** Bare-handed drawings already show the fists, so they need no glove. */
  private hidesGlove(pose: PoseName | null) {
    if (this.weapon.id !== 'unarmed') return false;
    return pose?.startsWith('unarmed_') || this.hasPose('unarmed_stance');
  }

  private renderBody(time: number, pose: PoseName | null) {
    let texture = this.textures.idle;
    let lean = 0;
    let shift = 0;
    let bob = Math.sin(time / 260) * 2;
    switch (this.state) {
      case 'MOVE':
        bob = this.grounded ? -Math.abs(Math.sin(time / 85)) * 7 : 0;
        lean = 0.05 * this.facing * Math.sign(this.vx);
        break;
      case 'DASH':
        lean = 0.2 * this.facing * Math.sign(this.vx);
        break;
      case 'WINDUP':
        lean = -0.1;
        shift = -8;
        break;
      case 'ACTIVE':
        texture = this.textures.attack;
        lean = 0.09;
        shift = 8;
        break;
      case 'RECOVERY':
        texture = this.textures.attack;
        lean = this.slipping ? 0.3 : 0.05;
        break;
      case 'BLOCK':
        texture = this.textures.block;
        lean = -0.06;
        break;
      case 'HURT':
      case 'KO':
        texture = this.textures.hurt;
        lean = -0.14;
        break;
      case 'STAGGER':
        texture = this.textures.hurt;
        lean = -0.1 + Math.sin(time / 70) * 0.06;
        break;
      case 'IDLE':
        break;
    }
    if (pose) {
      texture = `${this.character}_${pose}`;
      // The drawing already leans and steps, so only add a little extra motion.
      lean *= 0.35;
      bob *= 0.5;
      if (pose === 'ko') {
        lean = bob = 0;
        shift = KO_SHIFT;
      }
    }
    if (this.sprite.texture.key !== texture) {
      this.sprite.setTexture(texture);
      this.fitSprite();
    }
    this.sprite.setPosition(shift, bob).setRotation(lean);

    if (this.flashTicks > 0) {
      this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.sprite
        .setTint(this.scorchTicks > 0 ? 0xff9a5c : 0xffffff)
        .setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }

  private fitSprite() {
    this.sprite.setOrigin(0.5, 1);
    this.sprite.setScale(FIGHTER_HEIGHT / this.sprite.height);
  }
}

/** Pushes overlapping fighters apart, even when one is against a wall. */
export const separateFighters = (a: Fighter, b: Fighter, arena: ArenaDef) => {
  if (Math.abs(a.y - b.y) > 120) return;
  const left = a.x < b.x || (a.x === b.x && a.facing === 1) ? a : b;
  const right = left === a ? b : a;
  const overlap = BODY_HALF * 2 - (right.x - left.x);
  if (overlap <= 0) return;
  left.x -= overlap / 2;
  right.x += overlap / 2;
  left.settle(arena);
  right.settle(arena);
  const remaining = BODY_HALF * 2 - (right.x - left.x);
  if (remaining <= 0) return;
  if (left.x <= WORLD.margin) right.x += remaining;
  else left.x -= remaining;
  left.settle(arena);
  right.settle(arena);
};
