/**
 * The Unity v2 game's daily special fight: streaks and leaderboard rules,
 * shared by the server and its tests. The fight itself is picked by
 * dailyChallenge() in daily.ts, which v2's DailyChallenge.cs copies.
 *
 * This file has no imports, so Node can run it directly in tests.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** No real win is faster than this. */
export const V2_DAILY_MIN_MS = 3_000;
/** Longer fights are allowed, but can't be a real daily time. */
export const V2_DAILY_MAX_MS = 30 * 60 * 1000;
/** Allows for a slow "run started" request. */
const CLOCK_SLACK_MS = 6_000;

export type V2DailyEntry = {
  rank: number;
  name: string;
  /** Time to win, in milliseconds. */
  ms: number;
  isYou: boolean;
};

/** Read by DailyStatus in v2's DailyService.cs. Keep the field names the same. */
export type V2DailyStatus = {
  type: 'v2-daily';
  /** The server's date, which decides today's fight. */
  day: string;
  loggedIn: boolean;
  /** Days in a row with a win. 0 once a whole day is missed. */
  streak: number;
  bestStreak: number;
  clearedToday: boolean;
  /** The player's fastest win today, or 0 for none. */
  bestMs: number;
  /** The player's place today, or 0 for none. */
  rank: number;
  /** Players with a win today. */
  players: number;
  entries: V2DailyEntry[];
  /** Only true in the reply to a win that beat the player's time today. */
  newBest: boolean;
};

export type V2DailyStart = {
  type: 'v2-daily-start';
  runId: string;
  day: string;
};

export type V2StreakRecord = {
  lastDay: string | null;
  streak: number;
  bestStreak: number;
};

export type V2DailyResult = {
  runId: string;
  ms: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** The UTC date, as YYYY-MM-DD. */
export const toDay = (time: number) =>
  new Date(time).toISOString().slice(0, 10);

const isDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && toDay(time) === value;
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export const emptyStreak = (): V2StreakRecord => ({
  lastDay: null,
  streak: 0,
  bestStreak: 0,
});

/** Reads untrusted JSON. Anything unreadable counts as no streak. */
export const parseStreakRecord = (value: unknown): V2StreakRecord => {
  if (!isRecord(value)) return emptyStreak();
  const { lastDay, streak, bestStreak } = value;
  if (!isDay(lastDay) || !isCount(streak) || !isCount(bestStreak))
    return emptyStreak();
  return { lastDay, streak, bestStreak: Math.max(streak, bestStreak) };
};

/** A win on a day already won keeps the streak. A win the day after adds one. Anything else starts again. */
export const applyDailyWin = (
  record: V2StreakRecord,
  day: string
): V2StreakRecord => {
  if (record.lastDay === day) return record;
  const continues =
    record.lastDay !== null && daysBetween(record.lastDay, day) === 1;
  const streak = continues ? record.streak + 1 : 1;
  return {
    lastDay: day,
    streak,
    bestStreak: Math.max(streak, record.bestStreak),
  };
};

/** The streak still counts on the day after the last win, until that day ends. */
export const currentStreak = (record: V2StreakRecord, today: string) => {
  if (record.lastDay === null) return 0;
  const gap = daysBetween(record.lastDay, today);
  return gap === 0 || gap === 1 ? record.streak : 0;
};

export const parseDailyResult = (value: unknown): V2DailyResult | null => {
  if (!isRecord(value)) return null;
  const { runId, ms } = value;
  if (typeof runId !== 'string' || !/^[\w-]{8,64}$/.test(runId)) return null;
  if (!isCount(ms)) return null;
  return { runId, ms };
};

/**
 * Rejects impossible times. It cannot prove the fight happened, only that
 * the time fits since the server started the run.
 */
export const isPossibleDailyTime = (ms: number, elapsedMs: number) =>
  ms >= V2_DAILY_MIN_MS &&
  ms <= V2_DAILY_MAX_MS &&
  ms <= elapsedMs + CLOCK_SLACK_MS;
