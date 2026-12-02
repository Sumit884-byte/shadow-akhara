import type { Fighter } from './Fighter';
import { BODY_HALF, MAX_SEPARATION, emptyIntent } from './types';
import type { Direction, EnemyProfile, Intent } from './types';

/** How much likelier a rival is to guard against arrows than against a strike. */
const ARROW_CAUTION = 0.45;

const directionTo = (from: number, to: number): Direction =>
  to > from ? 1 : to < from ? -1 : 0;

/**
 * The closest item this fighter can get to. Fighters cannot walk too far apart,
 * so chasing an item beyond that limit would leave them stuck.
 */
const nearestReachable = (
  self: Fighter,
  foe: Fighter,
  items: readonly number[]
) =>
  items
    .filter((x) => Math.abs(x - foe.x) < MAX_SEPARATION)
    .sort((a, b) => Math.abs(a - self.x) - Math.abs(b - self.x))[0] ?? null;

/** Plays by the player's rules: it only produces an Intent, at human-like speed. */
export class EnemyBrain {
  private nextDecision = 0;
  private plan: Intent = emptyIntent();
  private seenAttack = -1;
  private guardFrom = 0;
  private guardUntil = 0;
  private braceFrom = 0;
  private braceUntil = 0;

  constructor(private readonly profile: EnemyProfile) {}

  decide(
    self: Fighter,
    foe: Fighter,
    dropX: number | null,
    tick: number,
    spares: readonly number[] = []
  ): Intent {
    if (tick >= this.braceFrom && tick < this.braceUntil)
      return { ...emptyIntent(), block: true };
    this.watchForAttack(self, foe, tick);
    if (tick >= this.guardFrom && tick < this.guardUntil)
      return { ...emptyIntent(), block: true };

    if (tick < this.nextDecision) {
      // Keep walking, but only press each button once.
      return { ...emptyIntent(), move: this.plan.move };
    }
    const { reactionTicks } = this.profile;
    this.nextDecision = tick + reactionTicks * (0.6 + Math.random() * 0.8);
    this.plan = this.choose(
      self,
      foe,
      nearestReachable(self, foe, dropX === null ? [] : [dropX]),
      nearestReachable(self, foe, spares)
    );
    return this.plan;
  }

  /** Called when arrows are coming. A greedy rival sometimes keeps fighting. */
  noticeArrows(tick: number, endsAt: number) {
    const { reactionTicks, blockChance } = this.profile;
    if (Math.random() >= blockChance + ARROW_CAUTION) return;
    this.braceFrom = tick + reactionTicks * (1 + Math.random());
    this.braceUntil = endsAt;
  }

  private watchForAttack(self: Fighter, foe: Fighter, tick: number) {
    if (foe.state !== 'WINDUP' || foe.attackId === this.seenAttack) return;
    this.seenAttack = foe.attackId;
    const gap = Math.abs(foe.x - self.x) - BODY_HALF;
    const { ranged } = foe.weapon;
    const thrown = foe.isThrowingWeapon && ranged;
    if (foe.attackKind === 'throw') return;
    if (!thrown && gap > foe.weapon.reach + 40) return;
    // Thrown weapons also need time to arrive.
    const arrival = foe.startupLeft + (thrown ? gap / thrown.speed : 0);

    const roll = Math.random();
    const { parryChance, blockChance } = this.profile;
    if (roll < parryChance) {
      // Raise the guard just before the strike lands.
      this.guardFrom = tick + Math.max(1, arrival - 3);
      this.guardUntil = this.guardFrom + 14;
    } else if (roll < parryChance + blockChance) {
      this.guardFrom = tick + 2;
      this.guardUntil = tick + arrival + 22;
    }
  }

  private choose(
    self: Fighter,
    foe: Fighter,
    dropX: number | null,
    spareX: number | null
  ): Intent {
    const intent = emptyIntent();
    const toFoe = directionTo(self.x, foe.x);
    const away = directionTo(foe.x, self.x);
    const gap = Math.abs(foe.x - self.x) - BODY_HALF;

    if (dropX !== null && self.weapon.id === 'unarmed') {
      if (Math.abs(dropX - self.x) < 80) intent.grab = true;
      else intent.move = directionTo(self.x, dropX);
      return intent;
    }

    const { deadZone, reach } = self.weapon;
    if (deadZone > 0 && gap < deadZone) {
      const roll = Math.random();
      if (roll < 0.3) intent.dash = away;
      else if (roll < 0.5 && gap < 55) intent.grab = true;
      else if (roll < 0.65) intent.light = true;
      else intent.move = away;
      return intent;
    }

    if (gap > reach + 50 && self.weapon.ranged) {
      if (self.ammo > 0 && Math.random() < this.profile.aggression * 0.6) {
        intent.heavy = true;
        return intent;
      }
      if (self.ammo === 0 && spareX !== null) {
        intent.move = directionTo(self.x, spareX);
        return intent;
      }
    }

    if (gap > reach - 6) {
      intent.move = toFoe;
      const roll = Math.random();
      if (gap > reach + 190 && roll < 0.22) intent.dash = toFoe;
      else if (roll > 0.95) intent.jump = true;
      return intent;
    }

    if (Math.random() < this.profile.aggression) {
      const roll = Math.random();
      if (foe.state === 'BLOCK' && gap < 55 && roll < 0.5) intent.grab = true;
      else if (foe.state === 'STAGGER' || roll < 0.35) {
        intent.heavy = true;
        // Bare-handed: towards the opponent is a knee, away is a push kick.
        if (self.weapon.id === 'unarmed') {
          if (gap < 62) intent.move = toFoe;
          else if (Math.random() < 0.4) intent.move = away;
        }
      } else {
        intent.light = true;
      }
    } else {
      const roll = Math.random();
      if (roll < 0.4) intent.move = away;
      else if (roll < 0.6) intent.move = toFoe;
    }
    return intent;
  }
}
