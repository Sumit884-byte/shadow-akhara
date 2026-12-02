import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import {
  applyDailyWin,
  currentStreak,
  emptyStreak,
  isPossibleDailyTime,
  parseStreakRecord,
  toDay,
} from '../../shared/v2daily';
import type {
  V2DailyEntry,
  V2DailyResult,
  V2DailyStatus,
  V2StreakRecord,
} from '../../shared/v2daily';

const PREFIX = 'akhara:v2daily:v1';
const BOARD_SIZE = 10;
const MAX_ATTEMPTS = 4;
/** How long a run can be reported after it starts. */
const RUN_TTL_SECONDS = 2 * 60 * 60;
/** Each day's board is kept for a week. */
const BOARD_TTL_SECONDS = 7 * 24 * 60 * 60;

const NAMES_KEY = `${PREFIX}:names`;
/** Times in milliseconds. Lower is better, so the fastest is at rank 0. */
const boardKey = (day: string) => `${PREFIX}:board:${day}`;
const streakKey = (userId: string) => `${PREFIX}:streak:${userId}`;
const runKey = (userId: string, runId: string) =>
  `${PREFIX}:run:${userId}:${runId}`;

export type Player = { userId: string; username: string };

type StoredRun = { startedAt: number; day: string };

const readStreak = async (userId: string): Promise<V2StreakRecord> => {
  const raw = await redis.get(streakKey(userId));
  if (!raw) return emptyStreak();
  try {
    return parseStreakRecord(JSON.parse(raw));
  } catch {
    return emptyStreak();
  }
};

const readRun = (raw: string | undefined): StoredRun | null => {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const startedAt = 'startedAt' in data ? data.startedAt : undefined;
    const day = 'day' in data ? data.day : undefined;
    return typeof startedAt === 'number' && typeof day === 'string'
      ? { startedAt, day }
      : null;
  } catch {
    return null;
  }
};

/** The server picks the ID, start time and day, so a client cannot backdate a run. */
export const startDailyRun = async (
  userId: string,
  now: number
): Promise<{ runId: string; day: string }> => {
  const runId = randomUUID();
  const day = toDay(now);
  const run: StoredRun = { startedAt: now, day };
  await redis.set(runKey(userId, runId), JSON.stringify(run), {
    expiration: new Date(now + RUN_TTL_SECONDS * 1000),
  });
  return { runId, day };
};

/**
 * Saves a win. Each run counts once. Returns null for an unknown or used run,
 * or an impossible time.
 */
export const saveDailyWin = async (
  { userId, username }: Player,
  result: V2DailyResult,
  now: number
): Promise<{ newBest: boolean } | null> => {
  const run = runKey(userId, result.runId);
  const streak = streakKey(userId);
  let lastError: unknown = new Error('The win was changed by another request');

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const tx = await redis.watch(run, streak);
    const stored = readRun(await redis.get(run));
    if (!stored || !isPossibleDailyTime(result.ms, now - stored.startedAt)) {
      await tx.unwatch();
      return null;
    }
    // A win that finishes after midnight still counts for the day the run started.
    const board = boardKey(stored.day);
    const [best, record] = await Promise.all([
      redis.zScore(board, userId),
      readStreak(userId),
    ]);
    const newBest = best === undefined || result.ms < best;
    try {
      await tx.multi();
      await tx.del(run);
      await tx.set(streak, JSON.stringify(applyDailyWin(record, stored.day)));
      await tx.hSet(NAMES_KEY, { [userId]: username });
      if (newBest) {
        await tx.zAdd(board, { member: userId, score: result.ms });
        await tx.expire(board, BOARD_TTL_SECONDS);
      }
      const replies = await tx.exec();
      // An empty reply means a watched key changed, so nothing was written.
      if (replies && replies.length > 0) return { newBest };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
};

/** Anyone can see the leaderboard. The streak and rank need a logged-in player. */
export const loadDailyStatus = async (
  userId: string | undefined,
  now: number,
  newBest = false
): Promise<V2DailyStatus> => {
  const day = toDay(now);
  const board = boardKey(day);
  const [top, players] = await Promise.all([
    redis.zRange(board, 0, BOARD_SIZE - 1, { by: 'rank' }),
    redis.zCard(board),
  ]);
  const names =
    top.length > 0
      ? await redis.hMGet(
          NAMES_KEY,
          top.map(({ member }) => member)
        )
      : [];
  const entries: V2DailyEntry[] = top.map(({ member, score }, index) => ({
    rank: index + 1,
    name: names[index] ?? 'Unknown fighter',
    ms: score,
    isYou: member === userId,
  }));

  const status: V2DailyStatus = {
    type: 'v2-daily',
    day,
    loggedIn: userId !== undefined,
    streak: 0,
    bestStreak: 0,
    clearedToday: false,
    bestMs: 0,
    rank: 0,
    players,
    entries,
    newBest,
  };
  if (!userId) return status;

  const [record, ms, rank] = await Promise.all([
    readStreak(userId),
    redis.zScore(board, userId),
    redis.zRank(board, userId),
  ]);
  status.streak = currentStreak(record, day);
  status.bestStreak = record.bestStreak;
  status.clearedToday = record.lastDay === day;
  if (ms !== undefined && rank !== undefined) {
    status.bestMs = ms;
    // zRank counts from the lowest score, which is the fastest time.
    status.rank = rank + 1;
  }
  return status;
};
