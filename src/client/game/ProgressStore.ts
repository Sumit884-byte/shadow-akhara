import { context } from '@devvit/web/client';
import { hasServer } from './platform';
import {
  applyVictory,
  createProgress,
  isRecord,
  parseProgress,
  parseVictory,
} from '../../shared/progress';
import { toDay } from '../../shared/daily';
import type {
  Progress,
  VictoryOutcome,
  VictoryReport,
} from '../../shared/progress';

const REQUEST_TIMEOUT_MS = 4000;

type ServerReply =
  | {
      kind: 'ok';
      progress: Progress;
      now: number;
      dailyClears: number;
    }
  | { kind: 'rejected' }
  | { kind: 'anonymous' }
  | { kind: 'offline' };

const storageKey = () => {
  // Saves are kept per user, so two people sharing a browser do not mix.
  try {
    return `shadow-akhara:v1:${context.userId ?? 'guest'}`;
  } catch {
    return 'shadow-akhara:v1:guest';
  }
};

const request = async (
  path: string,
  report?: VictoryReport
): Promise<ServerReply> => {
  // Saves progress in this browser, as for logged-out players on Reddit.
  if (!hasServer) return { kind: 'anonymous' };
  try {
    const response = await fetch(path, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...(report && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report),
      }),
    });
    if (response.status === 401) return { kind: 'anonymous' };
    if (response.status === 400) return { kind: 'rejected' };
    if (!response.ok) return { kind: 'offline' };
    const body: unknown = await response.json();
    if (!isRecord(body)) return { kind: 'offline' };
    const { now, dailyClears } = body;
    const progress = parseProgress(body.progress);
    if (!progress || typeof now !== 'number' || typeof dailyClears !== 'number')
      return { kind: 'offline' };
    return { kind: 'ok', progress, now, dailyClears };
  } catch {
    return { kind: 'offline' };
  }
};

/**
 * Redis holds the real save. `base` is the last state the server confirmed, and
 * `pending` holds wins it has not confirmed yet. Both are kept in localStorage,
 * and pending wins are sent again later, so going offline loses nothing.
 */
export class ProgressStore {
  private readonly key = storageKey();
  private base: Progress = createProgress();
  private pending: VictoryReport[] = [];
  private syncing: Promise<void> | null = null;
  private clockOffset = 0;
  /** Null until the server has answered. */
  dailyClears: number | null = null;
  /** True once the player has finished or skipped training. */
  trained = false;
  /** Whether arrow showers are on. They also have to be unlocked. */
  arrows = false;

  get today() {
    return toDay(Date.now() + this.clockOffset);
  }

  /** A new player, who should be offered training first. */
  get isNewcomer() {
    const { stageWins, handsWins, daily } = this.progress;
    const wins = [...Object.values(stageWins), ...Object.values(handsWins)];
    return (
      !this.trained && !daily.lastDay && wins.every((count) => count === 0)
    );
  }

  markTrained() {
    this.trained = true;
    this.writeLocal();
  }

  setArrows(enabled: boolean) {
    this.arrows = enabled;
    this.writeLocal();
  }

  get progress(): Progress {
    return this.pending.reduce(
      (current, report) => applyVictory(current, report)?.progress ?? current,
      this.base
    );
  }

  async load(): Promise<void> {
    this.readLocal();
    const reply = await request('/api/progress');
    if (reply.kind === 'ok') this.accept(reply);
    if (reply.kind === 'anonymous') this.keepLocally();
    this.writeLocal();
    if (reply.kind === 'ok') void this.sync();
  }

  recordVictory(report: VictoryReport): VictoryOutcome | null {
    const outcome = applyVictory(this.progress, report);
    if (!outcome) return null;
    this.pending.push(report);
    this.writeLocal();
    void this.sync();
    return outcome;
  }

  private sync(): Promise<void> {
    this.syncing ??= this.sendPending().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  private async sendPending(): Promise<void> {
    for (;;) {
      const report = this.pending[0];
      if (!report) return;
      const reply = await request('/api/victory', report);
      if (reply.kind === 'offline') return;
      if (reply.kind === 'anonymous') {
        this.keepLocally();
      } else {
        if (reply.kind === 'ok') this.accept(reply);
        this.pending.shift();
      }
      this.writeLocal();
    }
  }

  private accept(reply: Extract<ServerReply, { kind: 'ok' }>) {
    this.base = reply.progress;
    this.clockOffset = reply.now - Date.now();
    this.dailyClears = reply.dailyClears;
  }

  /** Logged-out players have no server save, so their wins stay in this browser. */
  private keepLocally() {
    this.base = this.progress;
    this.pending = [];
  }

  private readLocal() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const saved: unknown = JSON.parse(raw);
      if (!isRecord(saved)) return;
      this.base = parseProgress(saved.base) ?? this.base;
      this.trained = saved.trained === true;
      this.arrows = saved.arrows === true;
      if (Array.isArray(saved.pending)) {
        this.pending = saved.pending.flatMap(
          (entry: unknown) => parseVictory(entry) ?? []
        );
      }
    } catch (error) {
      console.warn('Could not read the local save:', error);
    }
  }

  private writeLocal() {
    try {
      localStorage.setItem(
        this.key,
        JSON.stringify({
          base: this.base,
          pending: this.pending,
          trained: this.trained,
          arrows: this.arrows,
        })
      );
    } catch (error) {
      console.warn('Could not write the local save:', error);
    }
  }
}
