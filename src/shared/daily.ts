import { STAGE_IDS, WEAPON_IDS } from './catalog';
import type { StageId, WeaponId } from './catalog';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The day of challenge number 1. */
const FIRST_DAY = '2026-11-30';
/** Every fourth challenge is hand-to-hand. */
const HANDS_EVERY = 4;

export const DAILY_RULES = [
  'classic',
  'looseGrip',
  'hardHits',
  'shortBout',
] as const;
export type DailyRule = (typeof DAILY_RULES)[number];

export type DailyChallenge = {
  day: string;
  number: number;
  stageId: StageId;
  playerWeapon: WeaponId;
  opponentWeapon: WeaponId;
  rule: DailyRule;
};

/** The UTC date, as YYYY-MM-DD. */
export const toDay = (time: number) =>
  new Date(time).toISOString().slice(0, 10);

export const isDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && toDay(time) === value;
};

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

const hash = (text: string) => {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++)
    value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  // Mixes the bits, so dates that differ by one digit give unrelated picks.
  value = Math.imul(value ^ (value >>> 15), 2246822507);
  return (value ^ (value >>> 13)) >>> 0;
};

const pick = <T>(list: readonly [T, ...T[]], seed: number): T =>
  list[seed % list.length] ?? list[0];

/** Depends only on the date, so every player and the server get the same bout. */
export const dailyChallenge = (day: string): DailyChallenge => {
  const number = daysBetween(FIRST_DAY, day) + 1;
  const base = {
    day,
    number,
    stageId: pick(STAGE_IDS, Math.abs(number - 1)),
    rule: pick(DAILY_RULES, hash(`${day}:rule`)),
  };
  if (number % HANDS_EVERY === 0)
    return { ...base, playerWeapon: 'unarmed', opponentWeapon: 'unarmed' };

  const [, first, ...rest] = WEAPON_IDS;
  const armed: readonly [WeaponId, ...WeaponId[]] = [first, ...rest];
  const playerIndex = hash(`${day}:player`) % armed.length;
  // Stepping by 1 or more, but less than a full loop, never repeats a weapon.
  const step = 1 + (hash(`${day}:rival`) % (armed.length - 1));
  return {
    ...base,
    playerWeapon: pick(armed, playerIndex),
    opponentWeapon: pick(armed, playerIndex + step),
  };
};
