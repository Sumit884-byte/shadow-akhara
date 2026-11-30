/**
 * Progression rules shared by the client and the server.
 * There is no currency: the only input is a won bout.
 */
import { BOUT_MODES, STAGE_IDS, STAGE_WEAPONS, WEAPON_IDS } from './catalog';
import type { BoutMode, StageId, WeaponId } from './catalog';
import { dailyChallenge, daysBetween, isDay } from './daily';

export * from './catalog';

export const MAX_TIER = 4;

export type DailyRecord = {
  lastDay: string | null;
  streak: number;
  bestStreak: number;
};

export type Progress = {
  /** Unlocked weapons and their Temper Tier (1 to MAX_TIER). */
  weapons: Partial<Record<WeaponId, number>>;
  stageWins: Record<StageId, number>;
  handsWins: Record<StageId, number>;
  daily: DailyRecord;
};

export type VictoryReport = {
  /** Unique per bout, so a retried request cannot grant a reward twice. */
  matchId: string;
  mode: BoutMode;
  stageId: StageId;
  opponentWeapon: WeaponId;
  /** The weapon in the player's hands at the knockout. */
  winningWeapon: WeaponId;
  /** The challenge date. Only set for daily bouts. */
  day: string | null;
};

export type VictoryOutcome = {
  progress: Progress;
  unlocked: WeaponId | null;
  /** Null for daily bouts, which use borrowed weapons. */
  tempered: { weaponId: WeaponId; tier: number; raised: boolean } | null;
  /** True for the first daily win of a new day. */
  dailyCleared: boolean;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isWeaponId = (value: unknown): value is WeaponId =>
  WEAPON_IDS.some((id) => id === value);

export const isStageId = (value: unknown): value is StageId =>
  STAGE_IDS.some((id) => id === value);

const isBoutMode = (value: unknown): value is BoutMode =>
  BOUT_MODES.some((mode) => mode === value);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const noWins = (): Record<StageId, number> => ({
  1: 0,
  2: 0,
  3: 0,
  4: 0,
  5: 0,
});

export const createProgress = (): Progress => ({
  weapons: { unarmed: 1 },
  stageWins: noWins(),
  handsWins: noWins(),
  daily: { lastDay: null, streak: 0, bestStreak: 0 },
});

const parseWins = (value: unknown) => {
  const wins = noWins();
  if (!isRecord(value)) return wins;
  for (const id of STAGE_IDS) {
    const count = value[id];
    if (isCount(count)) wins[id] = count;
  }
  return wins;
};

/**
 * Reads untrusted JSON. Returns null when it is not a progress object at all.
 * Saves made before a field existed get that field's default value.
 */
export const parseProgress = (value: unknown): Progress | null => {
  if (
    !isRecord(value) ||
    !isRecord(value.weapons) ||
    !isRecord(value.stageWins)
  )
    return null;
  const progress = createProgress();
  for (const id of WEAPON_IDS) {
    const tier = value.weapons[id];
    if (isCount(tier) && tier >= 1)
      progress.weapons[id] = Math.min(tier, MAX_TIER);
  }
  progress.stageWins = parseWins(value.stageWins);
  progress.handsWins = parseWins(value.handsWins);
  if (isRecord(value.daily)) {
    const { lastDay, streak, bestStreak } = value.daily;
    if (isDay(lastDay) && isCount(streak) && isCount(bestStreak))
      progress.daily = { lastDay, streak, bestStreak };
  }
  return progress;
};

export const parseVictory = (value: unknown): VictoryReport | null => {
  if (!isRecord(value)) return null;
  const { matchId, stageId, opponentWeapon, winningWeapon } = value;
  // Reports saved before modes existed were all duels.
  const mode = value.mode ?? 'duel';
  const day = value.day ?? null;
  if (typeof matchId !== 'string' || !/^[\w-]{8,64}$/.test(matchId))
    return null;
  if (!isBoutMode(mode) || !isStageId(stageId)) return null;
  if (!isWeaponId(opponentWeapon) || !isWeaponId(winningWeapon)) return null;
  if (mode === 'daily') {
    if (!isDay(day)) return null;
    return { matchId, mode, stageId, opponentWeapon, winningWeapon, day };
  }
  return { matchId, mode, stageId, opponentWeapon, winningWeapon, day: null };
};

export const isStageUnlocked = (progress: Progress, stageId: StageId) =>
  STAGE_IDS.every((id) => id >= stageId || progress.stageWins[id] > 0);

export const opponentWeaponFor = (
  progress: Progress,
  stageId: StageId
): WeaponId => {
  const pool = STAGE_WEAPONS[stageId];
  return (
    pool.find((id) => progress.weapons[id] === undefined) ??
    pool[progress.stageWins[stageId] % pool.length] ??
    pool[0]
  );
};

/** The streak as of today. It ends once a whole day has been missed. */
export const currentStreak = ({ daily }: Progress, today: string) =>
  daily.lastDay !== null && daysBetween(daily.lastDay, today) <= 1
    ? daily.streak
    : 0;

const temper = (progress: Progress, weaponId: WeaponId) => {
  const before = progress.weapons[weaponId] ?? 1;
  const tier = Math.min(before + 1, MAX_TIER);
  return { weaponId, tier, raised: tier > before };
};

const applyDuel = (
  progress: Progress,
  { stageId, opponentWeapon, winningWeapon }: VictoryReport
): VictoryOutcome | null => {
  if (!STAGE_WEAPONS[stageId].includes(opponentWeapon)) return null;
  // An unowned weapon can only have been snatched from this opponent.
  if (
    progress.weapons[winningWeapon] === undefined &&
    winningWeapon !== opponentWeapon
  )
    return null;

  const tempered = temper(progress, winningWeapon);
  return {
    progress: {
      ...progress,
      weapons: {
        ...progress.weapons,
        [opponentWeapon]: progress.weapons[opponentWeapon] ?? 1,
        [winningWeapon]: tempered.tier,
      },
      stageWins: {
        ...progress.stageWins,
        [stageId]: progress.stageWins[stageId] + 1,
      },
    },
    unlocked:
      progress.weapons[opponentWeapon] === undefined ? opponentWeapon : null,
    tempered,
    dailyCleared: false,
  };
};

/** Tempers bare hands, but does not unlock stages or weapons. */
const applyHands = (
  progress: Progress,
  { stageId, opponentWeapon, winningWeapon }: VictoryReport
): VictoryOutcome | null => {
  if (opponentWeapon !== 'unarmed' || winningWeapon !== 'unarmed') return null;
  const tempered = temper(progress, 'unarmed');
  return {
    progress: {
      ...progress,
      weapons: { ...progress.weapons, unarmed: tempered.tier },
      handsWins: {
        ...progress.handsWins,
        [stageId]: progress.handsWins[stageId] + 1,
      },
    },
    unlocked: null,
    tempered,
    dailyCleared: false,
  };
};

const applyDaily = (
  progress: Progress,
  report: VictoryReport
): VictoryOutcome | null => {
  const { day, stageId, opponentWeapon, winningWeapon } = report;
  if (day === null) return null;
  const challenge = dailyChallenge(day);
  const possible: WeaponId[] = [
    'unarmed',
    challenge.playerWeapon,
    challenge.opponentWeapon,
  ];
  if (
    stageId !== challenge.stageId ||
    opponentWeapon !== challenge.opponentWeapon ||
    !possible.includes(winningWeapon)
  )
    return null;

  const { lastDay, streak, bestStreak } = progress.daily;
  const gap = lastDay === null ? null : daysBetween(lastDay, day);
  const dailyCleared = gap === null || gap > 0;
  const nextStreak = gap === 1 ? streak + 1 : 1;
  return {
    progress: dailyCleared
      ? {
          ...progress,
          daily: {
            lastDay: day,
            streak: nextStreak,
            bestStreak: Math.max(bestStreak, nextStreak),
          },
        }
      : progress,
    unlocked: null,
    tempered: null,
    dailyCleared,
  };
};

/** Applies one win. Returns null when the report is impossible for this progress. */
export const applyVictory = (
  progress: Progress,
  report: VictoryReport
): VictoryOutcome | null => {
  if (report.mode === 'daily') return applyDaily(progress, report);
  if (!isStageUnlocked(progress, report.stageId)) return null;
  return report.mode === 'hands'
    ? applyHands(progress, report)
    : applyDuel(progress, report);
};
