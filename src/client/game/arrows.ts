import type { Progress, StageId } from '../../shared/progress';
import type { StrikeResult } from './combat';

/** Winning a weapon duel here unlocks the arrow shower option. */
export const ARROW_UNLOCK_STAGE: StageId = 2;

export const areArrowsUnlocked = (progress: Progress) =>
  progress.stageWins[ARROW_UNLOCK_STAGE] > 0;

const CALM = 480;
const WARNING = 90;
const WAVES = 3;
const WAVE_GAP = 24;
/** From the first wave landing to the last. */
const VOLLEY = (WAVES - 1) * WAVE_GAP;
const CYCLE = CALM + WARNING + VOLLEY + 1;

/** How long a guard must be held before it can stop arrows. */
export const BRACE_TICKS = 24;
/** How long each wave is in the air before it lands. */
export const ARROW_FLIGHT = 26;

export type ArrowPhase = 'calm' | 'warning' | 'volley';

export const arrowPhaseAt = (tick: number): ArrowPhase => {
  const time = tick % CYCLE;
  if (time < CALM) return 'calm';
  return time < CALM + WARNING ? 'warning' : 'volley';
};

export const doArrowsLand = (tick: number) => {
  const time = (tick % CYCLE) - CALM - WARNING;
  return time >= 0 && time % WAVE_GAP === 0;
};

/** When a shower that is first seen on this tick will be over. */
export const arrowsEndAt = (warningTick: number) =>
  warningTick + WARNING + VOLLEY + 1;

/** The damage from one wave. Showers hit both fighters equally hard. */
export const resolveArrows = (guardTicks: number): StrikeResult => {
  const braced = guardTicks >= BRACE_TICKS;
  return {
    outcome: braced ? 'block' : 'hit',
    damage: braced ? 0 : 7,
    grip: braced ? 2 : 8,
    knockback: 0,
    // A hit lasts past the next wave, so it is too late to start guarding.
    stun: braced ? 4 : WAVE_GAP + 6,
    critical: false,
  };
};
