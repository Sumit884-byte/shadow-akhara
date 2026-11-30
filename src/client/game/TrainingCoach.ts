import type { StrikeResult } from './combat';
import type { Fighter } from './Fighter';
import { BODY_HALF, MAX_GRIP, emptyIntent } from './types';
import type { AttackKind, Intent } from './types';

type LessonId = 'move' | 'light' | 'heavy' | 'block' | 'disarm' | 'snatch';
type Lesson = { id: LessonId; keys: string; touch: string };

const LESSONS: readonly [Lesson, ...Lesson[]] = [
  {
    id: 'move',
    keys: 'Move with A and D. Double-tap to dash.',
    touch: 'Move with ◀ and ▶. Double-tap to dash.',
  },
  {
    id: 'light',
    keys: 'Get close and press J for a fast Light strike.',
    touch: 'Get close and tap Light for a fast strike.',
  },
  {
    id: 'heavy',
    keys: 'Press K for a slower, stronger Heavy strike.',
    touch: 'Tap Heavy for a slower, stronger strike.',
  },
  {
    id: 'block',
    keys: 'Hold L to block. Press it just before a hit to parry.',
    touch: 'Hold Block. Tap it just before a hit to parry.',
  },
  {
    id: 'disarm',
    keys: 'The yellow bar is Grip. Keep hitting to empty it.',
    touch: 'The yellow bar is Grip. Keep hitting to empty it.',
  },
  {
    id: 'snatch',
    keys: 'Their weapon is loose! When it lands, go to the gold ring and press E.',
    touch:
      'Their weapon is loose! When it lands, go to the gold ring and tap Grab.',
  },
];

const WALK_GOAL = 140;
const WEAK_GRIP = 35;
const ATTACK_EVERY_TICKS = 100;

/** Teaches one skill at a time. Nobody can be knocked out during training. */
export class TrainingCoach {
  private index = 0;
  private walked = 0;
  private lessonDone = false;

  constructor(private readonly show: (text: string) => void) {
    this.announce();
  }

  /** The partner only fights back while the player is learning to block. */
  decide(enemy: Fighter, player: Fighter, tick: number): Intent {
    const intent = emptyIntent();
    if (this.lesson.id !== 'block') return intent;
    const gap = Math.abs(player.x - enemy.x) - BODY_HALF;
    const { reach, deadZone } = enemy.weapon;
    const towards = player.x > enemy.x ? 1 : -1;
    if (gap > reach - 15) intent.move = towards;
    else if (gap < deadZone) intent.move = towards === 1 ? -1 : 1;
    if (gap <= reach - 5 && tick % ATTACK_EVERY_TICKS === 0)
      intent.light = true;
    return intent;
  }

  onStrike(
    byPlayer: boolean,
    kind: AttackKind,
    outcome: StrikeResult['outcome']
  ) {
    const { id } = this.lesson;
    if (byPlayer && id === kind) this.lessonDone = true;
    if (!byPlayer && id === 'block' && outcome !== 'hit')
      this.lessonDone = true;
  }

  /** Runs once per tick. Returns true when every lesson is finished. */
  update(player: Fighter, enemy: Fighter): boolean {
    const { id } = this.lesson;
    if (id === 'move') {
      this.walked += Math.abs(player.x - player.prevX);
      if (this.walked >= WALK_GOAL) this.lessonDone = true;
    }
    if (id === 'disarm' && enemy.weapon.id === 'unarmed')
      this.lessonDone = true;
    if (id === 'snatch' && player.weapon.id !== 'unarmed')
      this.lessonDone = true;

    if (this.lessonDone) {
      this.lessonDone = false;
      this.index++;
      if (this.index >= LESSONS.length) return true;
      this.announce();
    }

    player.health = player.maxHealth;
    player.grip = MAX_GRIP;
    enemy.health = enemy.maxHealth;
    enemy.grip =
      this.lesson.id === 'disarm' ? Math.min(enemy.grip, WEAK_GRIP) : MAX_GRIP;
    return false;
  }

  private get lesson(): Lesson {
    return LESSONS[this.index] ?? LESSONS[0];
  }

  private announce() {
    const { keys, touch } = this.lesson;
    const usesTouch = document.body.classList.contains('touch');
    this.show(
      `${this.index + 1}/${LESSONS.length}: ${usesTouch ? touch : keys}`
    );
  }
}
