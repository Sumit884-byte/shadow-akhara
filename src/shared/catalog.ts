export const WEAPON_IDS = [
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
  'talwar',
  'sai',
  'tonfa',
  'nunchaku',
  'kama',
  'spear',
  'tabar',
  'kukri',
  'chakram',
  'biao',
  'shuriken',
  'francisca',
  'javelin',
] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

export const STAGE_IDS = [1, 2, 3, 4, 5] as const;
export type StageId = (typeof STAGE_IDS)[number];

/**
 * - duel: weapons, with unlocks and tempering.
 * - hands: both fighters are bare-handed.
 * - daily: everyone gets the same bout, with borrowed weapons.
 */
export const BOUT_MODES = ['duel', 'hands', 'daily'] as const;
export type BoutMode = (typeof BOUT_MODES)[number];

/** Weapons each stage's opponent can carry. Rematches bring the next unclaimed one. */
export const STAGE_WEAPONS: Record<
  StageId,
  readonly [WeaponId, ...WeaponId[]]
> = {
  1: ['lathi', 'katar', 'gada', 'talwar', 'knuckles', 'chakram'],
  2: ['escrima', 'nunchaku', 'tonfa', 'sai', 'biao'],
  3: ['katana', 'naginata', 'kama', 'shuriken'],
  4: ['warhammer', 'spear', 'tabar', 'francisca'],
  5: ['urumi', 'kukri', 'javelin'],
};
