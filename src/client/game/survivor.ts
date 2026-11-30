import { TIRED_AFTER_MS } from '../../shared/survivor';
import { STEP_MS } from './types';
import type { EnemyProfile } from './types';

/** Health recovered after each cleared round. */
export const ROUND_HEAL = 25;

/** A survivor run, carried from one round to the next. */
export type SurvivorRun = {
  /** The server's ID for this run, or null if the run cannot be ranked. */
  session: Promise<string | null>;
  cleared: number;
  /** Fighting time from earlier rounds. */
  ticks: number;
  health: number;
};

/** Rivals get tougher every round. Their power never stops rising. */
export const survivorEnemy = (
  base: EnemyProfile,
  round: number
): EnemyProfile => {
  const level = round - 1;
  return {
    ...base,
    health: Math.min(160, 55 + 7 * level),
    power: 0.65 + 0.06 * level,
    reactionTicks: Math.max(9, 23 - level),
    blockChance: Math.min(0.5, 0.18 + 0.03 * level),
    parryChance: Math.min(0.2, 0.02 + 0.015 * level),
    aggression: Math.min(0.8, 0.45 + 0.04 * level),
  };
};

/** Health lost on this tick from tiredness. It grows until the round must end. */
export const tirednessDamage = (fightTicks: number) => {
  const overtime = fightTicks - TIRED_AFTER_MS / STEP_MS;
  return overtime <= 0 ? 0 : 0.02 + overtime * 0.00005;
};

export const isTired = (fightTicks: number) => tirednessDamage(fightTicks) > 0;
