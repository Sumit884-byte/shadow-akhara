import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import { toDay } from '../../shared/daily';
import { isPossibleScore } from '../../shared/survivor';
import type {
  Board,
  SurvivorBoards,
  SurvivorScore,
} from '../../shared/survivor';

const PREFIX = 'akhara:survivor:v1';
const BOARD_SIZE = 10;
const MAX_ATTEMPTS = 4;
/** How long a run can be reported, including scores sent after going offline. */
const RUN_TTL_SECONDS = 6 * 60 * 60;
const DAY_BOARD_TTL_SECONDS = 7 * 24 * 60 * 60;

const ALL_TIME_KEY = `${PREFIX}:all`;
const NAMES_KEY = `${PREFIX}:names`;
const dayKey = (day: string) => `${PREFIX}:day:${day}`;
const runKey = (userId: string, runId: string) =>
  `${PREFIX}:run:${userId}:${runId}`;
/** Every save changes this, so two saves by one player cannot overlap. */
const guardKey = (userId: string) => `${PREFIX}:guard:${userId}`;

export type Player = { userId: string; username: string };

/** The server picks the ID and start time, so a client cannot backdate a run. */
export const startRun = async (
  userId: string,
  now: number
): Promise<string> => {
  const runId = randomUUID();
  await redis.set(runKey(userId, runId), String(now), {
    expiration: new Date(now + RUN_TTL_SECONDS * 1000),
  });
  return runId;
};

/** Returns false for an unknown run or an impossible score. */
export const saveScore = async (
  { userId, username }: Player,
  score: SurvivorScore,
  now: number
): Promise<boolean> => {
  const run = runKey(userId, score.runId);
  const guard = guardKey(userId);
  let lastError: unknown = new Error('Scores were changed by another request');

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const tx = await redis.watch(run, guard);
    const startedAt = Number((await redis.get(run)) ?? NaN);
    if (Number.isNaN(startedAt) || !isPossibleScore(score, now - startedAt)) {
      await tx.unwatch();
      return false;
    }

    // Late scores still count for the day the run started.
    const today = dayKey(toDay(startedAt));
    const [bestToday, bestEver] = await Promise.all([
      redis.zScore(today, userId),
      redis.zScore(ALL_TIME_KEY, userId),
    ]);
    const entry = { member: userId, score: score.ms };
    try {
      await tx.multi();
      await tx.set(guard, score.runId);
      await tx.expire(guard, RUN_TTL_SECONDS);
      await tx.hSet(NAMES_KEY, { [userId]: username });
      // Only a better time replaces the old one, so retries are harmless.
      if (score.ms > (bestEver ?? 0)) await tx.zAdd(ALL_TIME_KEY, entry);
      if (score.ms > (bestToday ?? 0)) {
        await tx.zAdd(today, entry);
        await tx.expire(today, DAY_BOARD_TTL_SECONDS);
      }
      const replies = await tx.exec();
      // An empty reply means a watched key changed, so nothing was written.
      if (replies && replies.length > 0) return true;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
};

const loadBoard = async (
  key: string,
  userId: string | undefined
): Promise<Board> => {
  const top = await redis.zRange(key, 0, BOARD_SIZE - 1, {
    by: 'rank',
    reverse: true,
  });
  const names =
    top.length > 0
      ? await redis.hMGet(
          NAMES_KEY,
          top.map(({ member }) => member)
        )
      : [];
  const entries = top.map(({ member, score }, index) => ({
    rank: index + 1,
    name: names[index] ?? 'Unknown fighter',
    ms: score,
    isYou: member === userId,
  }));
  if (!userId) return { entries, you: null };

  const [ms, fromBottom, total] = await Promise.all([
    redis.zScore(key, userId),
    redis.zRank(key, userId),
    redis.zCard(key),
  ]);
  return {
    entries,
    // zRank counts up from the lowest score.
    you:
      ms === undefined || fromBottom === undefined
        ? null
        : { rank: total - fromBottom, ms },
  };
};

export const loadBoards = async (
  userId: string | undefined,
  now: number
): Promise<SurvivorBoards> => {
  const [today, allTime] = await Promise.all([
    loadBoard(dayKey(toDay(now)), userId),
    loadBoard(ALL_TIME_KEY, userId),
  ]);
  return { today, allTime };
};
