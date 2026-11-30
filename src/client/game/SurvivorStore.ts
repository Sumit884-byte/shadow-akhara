import { context } from '@devvit/web/client';
import { hasServer } from './platform';
import { isRecord } from '../../shared/progress';
import { parseBoards, parseSurvivorScore } from '../../shared/survivor';
import type { SurvivorBoards, SurvivorScore } from '../../shared/survivor';

const REQUEST_TIMEOUT_MS = 4000;

/** - saved: on the server. - queued: will be sent later. - unranked: never will. */
export type ScoreStatus = 'saved' | 'queued' | 'unranked';

export type ScoreReport = {
  status: ScoreStatus;
  boards: SurvivorBoards | null;
};

export type SurvivorBest = { ms: number; rounds: number };

type Reply = { status: number; body: unknown };

const storageKey = () => {
  try {
    return `shadow-akhara:survivor:v1:${context.userId ?? 'guest'}`;
  } catch {
    return 'shadow-akhara:survivor:v1:guest';
  }
};

/** Returns null when the server could not be reached. */
const request = async (
  path: string,
  payload?: object
): Promise<Reply | null> => {
  if (!hasServer) return null;
  try {
    const response = await fetch(path, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...(payload && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    });
    const body: unknown = response.ok ? await response.json() : null;
    return { status: response.status, body };
  } catch {
    return null;
  }
};

const readBoards = (body: unknown) =>
  isRecord(body) ? parseBoards(body.boards) : null;

/** Sends survivor scores, and keeps unsent ones in localStorage to try again. */
export class SurvivorStore {
  private readonly key = storageKey();
  private readonly pending = new Map<string, SurvivorScore>();
  private readonly rejected = new Set<string>();
  private boards: SurvivorBoards | null = null;
  /** Requests run one at a time, so scores arrive in order. */
  private queue: Promise<void> = Promise.resolve();
  best: SurvivorBest | null = null;

  constructor() {
    this.readLocal();
  }

  async loadBoards(): Promise<SurvivorBoards | null> {
    await this.sendPending();
    const reply = await request('/api/survivor');
    return reply?.status === 200 ? readBoards(reply.body) : null;
  }

  /** Returns the run's ID, or null if this run cannot be ranked. */
  async start(): Promise<string | null> {
    const reply = await request('/api/survivor/start', {});
    return isRecord(reply?.body) && typeof reply.body.runId === 'string'
      ? reply.body.runId
      : null;
  }

  /** Returns true for a new personal best on this device. */
  recordBest(best: SurvivorBest): boolean {
    if (this.best && best.ms <= this.best.ms) return false;
    this.best = best;
    this.writeLocal();
    return true;
  }

  async report(
    runId: string | null,
    ms: number,
    rounds: number
  ): Promise<ScoreReport> {
    if (runId === null) return { status: 'unranked', boards: null };
    this.pending.set(runId, { runId, ms, rounds });
    this.writeLocal();
    this.boards = null;
    await this.sendPending();
    if (this.rejected.has(runId)) return { status: 'unranked', boards: null };
    return this.pending.has(runId)
      ? { status: 'queued', boards: null }
      : { status: 'saved', boards: this.boards };
  }

  private sendPending(): Promise<void> {
    this.queue = this.queue.then(() => this.sendAll());
    return this.queue;
  }

  private async sendAll() {
    for (const score of [...this.pending.values()]) {
      const reply = await request('/api/survivor/score', score);
      if (!reply || reply.status >= 500) return;
      if (reply.status === 200) this.boards = readBoards(reply.body);
      else this.rejected.add(score.runId);
      // Keep it if a newer score for the same run was added meanwhile.
      if (this.pending.get(score.runId) === score)
        this.pending.delete(score.runId);
      this.writeLocal();
    }
  }

  private readLocal() {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.key) ?? '{}');
      if (!isRecord(saved)) return;
      if (isRecord(saved.best)) {
        const { ms, rounds } = saved.best;
        if (typeof ms === 'number' && typeof rounds === 'number')
          this.best = { ms, rounds };
      }
      if (!Array.isArray(saved.pending)) return;
      for (const entry of saved.pending) {
        const score = parseSurvivorScore(entry);
        if (score) this.pending.set(score.runId, score);
      }
    } catch (error) {
      console.warn('Could not read survivor scores:', error);
    }
  }

  private writeLocal() {
    try {
      localStorage.setItem(
        this.key,
        JSON.stringify({
          best: this.best,
          pending: [...this.pending.values()],
        })
      );
    } catch (error) {
      console.warn('Could not save survivor scores:', error);
    }
  }
}
