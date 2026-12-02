import type { StageId, WeaponId } from '../../shared/progress';

/** The simulation runs at a fixed 60 ticks per second. All frame data is in ticks. */
export const STEP_MS = 1000 / 60;

export const WORLD = {
  width: 1600,
  top: -250,
  bottom: 750,
  groundY: 600,
  margin: 60,
} as const;

export const FIGHTER_HEIGHT = 240;
export const BODY_HALF = 36;
export const MAX_GRIP = 100;
/** Fighters cannot walk further apart than this, so both fit on a phone screen. */
export const MAX_SEPARATION = 700;

export type Direction = -1 | 0 | 1;
export type Facing = -1 | 1;
export type AttackKind = 'light' | 'heavy' | 'throw';

/** Bare-handed moves beyond the basic jab (light) and roundhouse (heavy). */
export const HAND_TECHNIQUES = [
  'cross',
  'elbow',
  'knee',
  'pushkick',
  'flyingknee',
] as const;
export type HandTechnique = (typeof HAND_TECHNIQUES)[number];

/** Fighting styles with their own poses. Similar weapons share one. */
export const POSE_STYLES = [
  'unarmed',
  'lathi',
  'katar',
  'katana',
  'escrima',
  'warhammer',
  'naginata',
  'urumi',
  'gada',
  'knuckles',
  'nunchaku',
  'spear',
  'sai',
  'talwar',
  'thrown',
] as const;
export type PoseStyle = (typeof POSE_STYLES)[number];

export type FighterState =
  | 'IDLE'
  | 'MOVE'
  | 'DASH'
  | 'WINDUP'
  | 'ACTIVE'
  | 'RECOVERY'
  | 'BLOCK'
  | 'HURT'
  | 'STAGGER'
  | 'KO';

/** One tick of input. The keyboard, touch buttons and AI all produce this. */
export type Intent = {
  move: Direction;
  block: boolean;
  dash: Direction;
  jump: boolean;
  light: boolean;
  heavy: boolean;
  grab: boolean;
};

export const emptyIntent = (): Intent => ({
  move: 0,
  block: false,
  dash: 0,
  jump: false,
  light: false,
  heavy: false,
  grab: false,
});

export type Move = {
  startup: number;
  active: number;
  recovery: number;
  /** Extra recovery when the move touches nothing. */
  whiff: number;
  damage: number;
  grip: number;
  /** Separate hits, spread over the active frames. */
  hits: number;
  /** Launch speed in pixels per tick. */
  knockback: number;
  stun: number;
  lunge: number;
};

/** Hand position from the fighter's feet, facing right. Angle 0 points forward. */
export type HandPose = { handX: number; handY: number; angle: number };

export type SocketAngles = {
  idle: number;
  windup: number;
  active: number;
  recovery: number;
  block: number;
};

/** A Heavy that throws the weapon. The fighter always keeps one for close range. */
export type RangedDef = {
  /** Throws carried, not counting the weapon kept in hand. */
  ammo: number;
  /** How many leave the hand at once. */
  volley: number;
  move: Move;
  /** Forward speed, upward speed and gravity, in pixels per tick. */
  speed: number;
  lift: number;
  gravity: number;
  /** Degrees turned per tick. At 0, it points where it is going. */
  spin: number;
};

export type WeaponDef = {
  id: WeaponId;
  name: string;
  style: string;
  trait: string;
  reach: number;
  /** Closer than this, the weapon is too long to hit properly. */
  deadZone: number;
  moveSpeed: number;
  parryWindow: number;
  /** Grip the attacker loses when this weapon parries them. */
  parryGrip: number;
  /** Multiplies grip damage when the strike is blocked. */
  blockGrip: number;
  guardCrush: boolean;
  /** Multiplies damage when inside the opponent's dead zone. */
  insideCrit: number;
  /** How long this weapon's wielder is open after being parried. */
  parriedStagger: number;
  /** Strikes that can be chained when they connect. */
  chain: number;
  light: Move;
  heavy: Move;
  /** Replaces Heavy while there are weapons left to throw. */
  ranged?: RangedDef;
  poseStyle: PoseStyle;
  socket: SocketAngles;
  art: { length: number; gripX: number; gripY: number; color: string };
};

export type EnemyProfile = {
  name: string;
  texture: string;
  health: number;
  power: number;
  reactionTicks: number;
  blockChance: number;
  parryChance: number;
  aggression: number;
};

/** A looping music file in public/assets/music, named without its extension. */
export type MusicTrack = {
  file: string;
  /** Length of the loop itself, without the padding at both ends. */
  loopSeconds: number;
};

export type ArenaDef = {
  id: StageId;
  name: string;
  texture: string;
  music: MusicTrack;
  hazard: string;
  enemy: EnemyProfile;
  /** How quickly a walking fighter reaches the speed they want (0 to 1). */
  traction: number;
  /** How quickly knockback and lunges die out (0 to 1). */
  drag: number;
  rain: boolean;
  whiffSlide: number;
  archHeight: number;
  pillars: readonly number[];
  wind: boolean;
  braziers: boolean;
  colors: {
    skyTop: string;
    skyBottom: string;
    far: string;
    near: string;
    ground: number;
    groundEdge: number;
  };
};

export type Wind = { active: Direction; warning: Direction };
