import { MAX_TIER } from '../../shared/progress';
import type { AttackKind, Move, WeaponDef } from './types';

const DEAD_ZONE_DAMAGE = 0.45;
const SLIP_GRIP = 1.6;
const BLOCK_CHIP = 0.12;

/** A small edge per tier. Skill still decides the bout. */
export const temperPower = (tier: number) =>
  1 + 0.05 * (Math.min(Math.max(tier, 1), MAX_TIER) - 1);

export type Strike = {
  kind: AttackKind;
  move: Move;
  weapon: WeaponDef;
  tier: number;
  power: number;
  /** Distance from the attacker to the defender's nearest edge. */
  gap: number;
  defenderWeapon: WeaponDef;
  blocking: boolean;
  parrying: boolean;
  slipping: boolean;
};

export type StrikeResult = {
  outcome: 'hit' | 'block' | 'crush' | 'parry';
  damage: number;
  grip: number;
  knockback: number;
  stun: number;
  critical: boolean;
};

export const resolveStrike = (strike: Strike): StrikeResult => {
  const { move, weapon, defenderWeapon, gap } = strike;
  const isThrow = strike.kind === 'throw';
  if (strike.parrying && !isThrow) {
    return {
      outcome: 'parry',
      damage: 0,
      grip: 0,
      knockback: 0,
      stun: 0,
      critical: false,
    };
  }

  const power = isThrow
    ? strike.power
    : strike.power * temperPower(strike.tier);
  let damage = move.damage * power;
  let grip = move.grip * power;
  let critical = false;
  if (!isThrow && gap < weapon.deadZone) {
    damage *= DEAD_ZONE_DAMAGE;
    grip *= DEAD_ZONE_DAMAGE;
  } else if (
    !isThrow &&
    weapon.insideCrit > 1 &&
    defenderWeapon.deadZone > 0 &&
    gap < defenderWeapon.deadZone
  ) {
    damage *= weapon.insideCrit;
    critical = true;
  }
  if (strike.slipping) grip *= SLIP_GRIP;

  if (strike.blocking && !isThrow) {
    const crush = weapon.guardCrush && strike.kind === 'heavy';
    return {
      outcome: crush ? 'crush' : 'block',
      damage: damage * (crush ? 0.35 : BLOCK_CHIP),
      grip: grip * weapon.blockGrip,
      knockback: move.knockback * 0.6,
      stun: crush ? 30 : 10,
      critical: false,
    };
  }
  return {
    outcome: 'hit',
    damage,
    grip,
    knockback: move.knockback,
    stun: move.stun,
    critical,
  };
};
