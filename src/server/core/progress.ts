import { redis } from '@devvit/web/server';
import {
  applyVictory,
  createProgress,
  isRecord,
  parseProgress,
} from '../../shared/progress';
import { daysBetween, toDay } from '../../shared/daily';
import type { Progress, VictoryReport } from '../../shared/progress';

type StoredProgress = { progress: Progress; recentMatches: string[] };

const MAX_ATTEMPTS = 4;
const REMEMBERED_MATCHES = 32;
const CLEARS_TTL_SECONDS = 7 * 24 * 60 * 60;
/** Allows for bouts that cross midnight and for wins synced a little late. */
const DAILY_GRACE_DAYS = 1;

const progressKey = (userId: string) => `akhara:progress:v1:${userId}`;

const clearsKey = (day: string) => `akhara:daily:v1:${day}:clears`;

const decode = (raw: string | undefined): StoredProgress => {
  if (!raw) return { progress: createProgress(), recentMatches: [] };
  const data: unknown = JSON.parse(raw);
  const progress = isRecord(data) ? parseProgress(data.progress) : null;
  // Fail instead of overwriting a save that cannot be read.
  if (!isRecord(data) || !progress)
    throw new Error('Stored progress is invalid');
  const recentMatches = Array.isArray(data.recentMatches)
    ? data.recentMatches.filter((id) => typeof id === 'string')
    : [];
  return { progress, recentMatches };
};

export const loadProgress = async (userId: string): Promise<Progress> =>
  decode(await redis.get(progressKey(userId))).progress;

export const loadDailyClears = async (now: number): Promise<number> =>
  Number((await redis.get(clearsKey(toDay(now)))) ?? 0);

/** Returns null when the report is not possible for the player's saved progress. */
export const saveVictory = async (
  userId: string,
  report: VictoryReport,
  now: number
): Promise<Progress | null> => {
  const { day } = report;
  if (day !== null) {
    const age = daysBetween(day, toDay(now));
    if (age < 0 || age > DAILY_GRACE_DAYS) return null;
  }
  const key = progressKey(userId);
  let lastError: unknown = new Error('Progress was changed by another request');

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const tx = await redis.watch(key);
    const stored = decode(await redis.get(key));
    if (stored.recentMatches.includes(report.matchId)) {
      await tx.unwatch();
      return stored.progress;
    }
    const outcome = applyVictory(stored.progress, report);
    if (!outcome) {
      await tx.unwatch();
      return null;
    }
    const next: StoredProgress = {
      progress: outcome.progress,
      recentMatches: [...stored.recentMatches, report.matchId].slice(
        -REMEMBERED_MATCHES
      ),
    };
    try {
      await tx.multi();
      await tx.set(key, JSON.stringify(next));
      if (day !== null && outcome.dailyCleared) {
        await tx.incrBy(clearsKey(day), 1);
        await tx.expire(clearsKey(day), CLEARS_TTL_SECONDS);
      }
      const replies = await tx.exec();
      // An empty reply means the watched key changed, so nothing was written.
      if (replies && replies.length > 0) return next.progress;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
};
