import { dailyChallenge } from '../../shared/daily';
import type { DailyChallenge, DailyRule } from '../../shared/daily';
import {
  STAGE_IDS,
  WEAPON_IDS,
  isStageUnlocked,
  opponentWeaponFor,
} from '../../shared/progress';
import { formatTime } from '../../shared/survivor';
import type {
  BoutMode,
  Progress,
  StageId,
  WeaponId,
} from '../../shared/progress';
import { ARENAS } from './arenas';
import { areArrowsUnlocked } from './arrows';
import { survivorEnemy } from './survivor';
import type { EnemyProfile } from './types';
import { WEAPONS } from './weapons';

/** The modes shown as tabs in the menu. */
export type MenuMode = BoutMode | 'survivor';
export type SceneMode = MenuMode | 'training';

export type RuleEffect = {
  name: string;
  hint: string;
  damage: number;
  grip: number;
  health: number;
};

/** Daily rules affect both fighters equally. */
export const RULES: Record<DailyRule, RuleEffect> = {
  classic: {
    name: 'Classic',
    hint: 'Standard rules',
    damage: 1,
    grip: 1,
    health: 1,
  },
  looseGrip: {
    name: 'Loose Grip',
    hint: 'Strikes drain 50% more Grip',
    damage: 1,
    grip: 1.5,
    health: 1,
  },
  hardHits: {
    name: 'Hard Hits',
    hint: 'Strikes deal 30% more damage',
    damage: 1.3,
    grip: 1,
    health: 1,
  },
  shortBout: {
    name: 'Short Bout',
    hint: 'Both fighters start with 40% less health',
    damage: 1,
    grip: 1,
    health: 0.6,
  },
};

/** Everything that decides how one bout is set up. */
export type Bout = {
  mode: SceneMode;
  stageId: StageId;
  playerWeapon: WeaponId;
  playerTier: number;
  opponentWeapon: WeaponId;
  opponentTier: number;
  enemy: EnemyProfile;
  rule: RuleEffect;
  arrows: boolean;
  daily: DailyChallenge | null;
};

export type BoutRequest = {
  mode: SceneMode;
  stageId: StageId | null;
  weaponId: WeaponId;
  /** The survivor round, counting from 1. Other modes ignore it. */
  round: number;
  today: string;
  progress: Progress;
  /** Whether the player has turned arrow showers on. */
  arrows: boolean;
};

export const createBout = (request: BoutRequest): Bout => {
  const { mode, progress, weaponId } = request;
  const tierOf = (id: WeaponId) => progress.weapons[id] ?? 1;

  if (mode === 'survivor') {
    const stageId = STAGE_IDS[(request.round - 1) % STAGE_IDS.length] ?? 1;
    const armed = WEAPON_IDS.filter((id) => id !== 'unarmed');
    return {
      mode,
      stageId,
      // Every weapon is available at Tier 1, so unlocks give no advantage.
      playerWeapon: weaponId,
      playerTier: 1,
      opponentWeapon:
        armed[Math.floor(Math.random() * armed.length)] ?? 'lathi',
      opponentTier: 1,
      enemy: survivorEnemy(ARENAS[stageId].enemy, request.round),
      rule: RULES.classic,
      // Leaderboard runs all follow the same rules.
      arrows: false,
      daily: null,
    };
  }

  if (mode === 'daily') {
    const daily = dailyChallenge(request.today);
    return {
      mode,
      stageId: daily.stageId,
      playerWeapon: daily.playerWeapon,
      opponentWeapon: daily.opponentWeapon,
      // Everyone fights at Tier 1, so saved progress gives no advantage.
      playerTier: 1,
      opponentTier: 1,
      enemy: ARENAS[daily.stageId].enemy,
      rule: RULES[daily.rule],
      arrows: false,
      daily,
    };
  }

  const latest = STAGE_IDS.findLast((id) => isStageUnlocked(progress, id)) ?? 1;
  const stageId = mode === 'training' ? 1 : (request.stageId ?? latest);
  const owned = progress.weapons[weaponId] !== undefined;
  const playerWeapon = mode === 'duel' && owned ? weaponId : 'unarmed';
  let opponentWeapon = opponentWeaponFor(progress, stageId);
  if (mode === 'hands') opponentWeapon = 'unarmed';
  if (mode === 'training') opponentWeapon = 'lathi';
  return {
    mode,
    stageId,
    playerWeapon,
    opponentWeapon,
    playerTier: tierOf(playerWeapon),
    // Matches the player's own tier, so a snatched weapon keeps its look.
    opponentTier: tierOf(opponentWeapon),
    enemy: ARENAS[stageId].enemy,
    rule: RULES.classic,
    arrows:
      mode !== 'training' && request.arrows && areArrowsUnlocked(progress),
    daily: null,
  };
};

export const describeDaily = ({
  playerWeapon,
  opponentWeapon,
}: DailyChallenge) =>
  playerWeapon === 'unarmed'
    ? 'Hand-to-hand'
    : `${WEAPONS[playerWeapon].name} vs ${WEAPONS[opponentWeapon].name}`;

export const shareText = (
  daily: DailyChallenge,
  seconds: number,
  health: number,
  streak: number
) =>
  [
    `Shadow Akhara Daily #${daily.number}`,
    `${describeDaily(daily)}, ${ARENAS[daily.stageId].name}`,
    `Won in ${seconds}s with ${health}% health left`,
    `Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`,
  ].join('\n');

export const survivorShareText = (ms: number, rounds: number) =>
  [
    'Shadow Akhara Survivor',
    `Survived ${formatTime(ms)}`,
    `Rounds cleared: ${rounds}`,
  ].join('\n');
