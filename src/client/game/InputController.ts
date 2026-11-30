import { emptyIntent } from './types';
import type { Direction, Intent } from './types';

export const ACTIONS = [
  'left',
  'right',
  'jump',
  'light',
  'heavy',
  'block',
  'grab',
] as const;
export type Action = (typeof ACTIONS)[number];

const KEYS = new Map<string, Action>([
  ['KeyA', 'left'],
  ['ArrowLeft', 'left'],
  ['KeyD', 'right'],
  ['ArrowRight', 'right'],
  ['KeyW', 'jump'],
  ['ArrowUp', 'jump'],
  ['KeyJ', 'light'],
  ['KeyZ', 'light'],
  ['KeyK', 'heavy'],
  ['KeyX', 'heavy'],
  ['KeyL', 'block'],
  ['ShiftLeft', 'block'],
  ['ShiftRight', 'block'],
  ['KeyE', 'grab'],
  ['Space', 'grab'],
]);

const DOUBLE_TAP_MS = 240;

/** Combines keyboard and touch. Presses are kept until a simulation tick reads them. */
export class InputController {
  private enabled = false;
  /** Which keys or touches are holding each action down. */
  private readonly held = new Map<Action, Set<string>>();
  private readonly pressed = new Set<Action>();
  private dash: Direction = 0;
  private lastTap: { action: Action; time: number } | null = null;

  constructor() {
    window.addEventListener('keydown', (event) => {
      const action = KEYS.get(event.code);
      if (!action || !this.enabled) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (!event.repeat) this.press(action, event.code);
    });
    window.addEventListener('keyup', (event) => {
      const action = KEYS.get(event.code);
      if (action) this.release(action, event.code);
    });
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.clear();
  }

  press(action: Action, source: string) {
    if (!this.enabled) return;
    const sources = this.held.get(action) ?? new Set<string>();
    sources.add(source);
    this.held.set(action, sources);
    this.pressed.add(action);

    if (action === 'left' || action === 'right') {
      const time = performance.now();
      if (
        this.lastTap?.action === action &&
        time - this.lastTap.time < DOUBLE_TAP_MS
      ) {
        this.dash = action === 'left' ? -1 : 1;
        this.lastTap = null;
      } else {
        this.lastTap = { action, time };
      }
    }
  }

  release(action: Action, source: string) {
    this.held.get(action)?.delete(source);
  }

  /** Reads the input for one tick and clears the stored presses. */
  consume(): Intent {
    const intent = emptyIntent();
    const left = this.isHeld('left');
    const right = this.isHeld('right');
    if (left !== right) intent.move = left ? -1 : 1;
    // A tap shorter than one tick still counts as a block.
    intent.block = this.isHeld('block') || this.pressed.has('block');
    intent.jump = this.pressed.has('jump');
    intent.light = this.pressed.has('light');
    intent.heavy = this.pressed.has('heavy');
    intent.grab = this.pressed.has('grab');
    intent.dash = this.dash;
    this.pressed.clear();
    this.dash = 0;
    return intent;
  }

  private isHeld(action: Action) {
    return (this.held.get(action)?.size ?? 0) > 0;
  }

  private clear() {
    this.held.clear();
    this.pressed.clear();
    this.dash = 0;
    this.lastTap = null;
  }
}
