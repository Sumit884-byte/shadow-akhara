import { isRecord } from './progress';

/** After this long in one round, the player starts losing health. */
export const TIRED_AFTER_MS = 40_000;
/** Tiredness ends every round before this, so waiting cannot raise a score forever. */
export const MAX_ROUND_MS = 75_000;
const MIN_ROUND_MS = 1_000;
const MAX_ROUNDS = 1_000;
/** Allows for a slow "run started" request. */
const CLOCK_SLACK_MS = 6_000;

export type SurvivorScore = {
  runId: string;
  /** Time spent fighting. Menus and round intros do not count. */
  ms: number;
  /** Rounds cleared. */
  rounds: number;
};

export type BoardEntry = {
  rank: number;
  name: string;
  ms: number;
  isYou: boolean;
};

export type Board = {
  entries: BoardEntry[];
  you: { rank: number; ms: number } | null;
};

export type SurvivorBoards = { today: Board; allTime: Board };

const isWhole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export const parseSurvivorScore = (value: unknown): SurvivorScore | null => {
  if (!isRecord(value)) return null;
  const { runId, ms, rounds } = value;
  if (typeof runId !== 'string' || !/^[\w-]{8,64}$/.test(runId)) return null;
  if (!isWhole(ms) || ms === 0 || !isWhole(rounds) || rounds > MAX_ROUNDS)
    return null;
  return { runId, ms, rounds };
};

/**
 * Rejects impossible scores. It cannot prove the fights happened, only that
 * they fit in the time since the server started the run.
 */
export const isPossibleScore = (
  { ms, rounds }: SurvivorScore,
  elapsedMs: number
) =>
  ms <= elapsedMs + CLOCK_SLACK_MS &&
  ms <= (rounds + 1) * MAX_ROUND_MS &&
  ms >= rounds * MIN_ROUND_MS;

const parseBoard = (value: unknown): Board | null => {
  if (!isRecord(value) || !Array.isArray(value.entries)) return null;
  const entries = value.entries.flatMap((entry: unknown) => {
    if (!isRecord(entry)) return [];
    const { rank, name, ms, isYou } = entry;
    return isWhole(rank) && isWhole(ms) && typeof name === 'string'
      ? [{ rank, name, ms, isYou: isYou === true }]
      : [];
  });
  const { you } = value;
  return {
    entries,
    you:
      isRecord(you) && isWhole(you.rank) && isWhole(you.ms)
        ? { rank: you.rank, ms: you.ms }
        : null,
  };
};

export const parseBoards = (value: unknown): SurvivorBoards | null => {
  if (!isRecord(value)) return null;
  const today = parseBoard(value.today);
  const allTime = parseBoard(value.allTime);
  return today && allTime ? { today, allTime } : null;
};

/** For example, 2:05.3 */
export const formatTime = (ms: number) => {
  const tenths = Math.floor(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`;
};
