import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  DecrementResponse,
  IncrementResponse,
  InitResponse,
  ProgressResponse,
  SurvivorBoardsResponse,
  SurvivorStartResponse,
} from '../../shared/api';
import { parseVictory } from '../../shared/progress';
import type { Progress } from '../../shared/progress';
import { parseSurvivorScore } from '../../shared/survivor';
import { loadBoards, saveScore, startRun } from '../core/survivor';
import { loadDailyClears, loadProgress, saveVictory } from '../core/progress';
import { parseDailyResult } from '../../shared/v2daily';
import type { V2DailyStart, V2DailyStatus } from '../../shared/v2daily';
import { loadDailyStatus, saveDailyWin, startDailyRun } from '../core/v2daily';

type ErrorResponse = {
  status: 'error';
  message: string;
};

const progressResponse = async (
  progress: Progress,
  now: number
): Promise<ProgressResponse> => ({
  type: 'progress',
  progress,
  now,
  dailyClears: await loadDailyClears(now),
});

export const api = new Hono();

api.get('/init', async (c) => {
  const { postId } = context;

  if (!postId) {
    console.error('API Init Error: postId not found in devvit context');
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required but missing from context',
      },
      400
    );
  }

  try {
    const [count, username] = await Promise.all([
      redis.get('count'),
      reddit.getCurrentUsername(),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      postId: postId,
      count: count ? parseInt(count) : 0,
      username: username ?? 'anonymous',
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    let errorMessage = 'Unknown error during initialization';
    if (error instanceof Error) {
      errorMessage = `Initialization failed: ${error.message}`;
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage },
      400
    );
  }
});

api.post('/increment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', 1);
  return c.json<IncrementResponse>({
    count,
    postId,
    type: 'increment',
  });
});

api.post('/decrement', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', -1);
  return c.json<DecrementResponse>({
    count,
    postId,
    type: 'decrement',
  });
});

api.get('/progress', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to save progress' },
      401
    );
  }

  try {
    const progress = await loadProgress(userId);
    return c.json(await progressResponse(progress, Date.now()));
  } catch (error) {
    console.error('Failed to load progress:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not load progress' },
      500
    );
  }
});

api.post('/victory', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to save progress' },
      401
    );
  }

  const body: unknown = await c.req.json().catch(() => null);
  const report = parseVictory(body);
  if (!report) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid victory report' },
      400
    );
  }

  try {
    const now = Date.now();
    const progress = await saveVictory(userId, report, now);
    if (!progress) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Victory does not match saved progress' },
        400
      );
    }
    return c.json(await progressResponse(progress, now));
  } catch (error) {
    console.error('Failed to save victory:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not save victory' },
      500
    );
  }
});

/** Anyone can see the leaderboard, but only logged-in players can join it. */
api.get('/survivor', async (c) => {
  try {
    const boards = await loadBoards(context.userId, Date.now());
    return c.json<SurvivorBoardsResponse>({ type: 'survivor-boards', boards });
  } catch (error) {
    console.error('Failed to load the leaderboard:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not load the leaderboard' },
      500
    );
  }
});

api.post('/survivor/start', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to join the leaderboard' },
      401
    );
  }

  try {
    const runId = await startRun(userId, Date.now());
    return c.json<SurvivorStartResponse>({ type: 'survivor-start', runId });
  } catch (error) {
    console.error('Failed to start a survivor run:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not start the run' },
      500
    );
  }
});

api.post('/survivor/score', async (c) => {
  const { userId, username } = context;
  if (!userId || !username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to join the leaderboard' },
      401
    );
  }

  const body: unknown = await c.req.json().catch(() => null);
  const score = parseSurvivorScore(body);
  if (!score) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid score' },
      400
    );
  }

  try {
    const now = Date.now();
    if (!(await saveScore({ userId, username }, score, now))) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'This score is not possible for this run' },
        400
      );
    }
    const boards = await loadBoards(userId, now);
    return c.json<SurvivorBoardsResponse>({ type: 'survivor-boards', boards });
  } catch (error) {
    console.error('Failed to save a survivor score:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not save the score' },
      500
    );
  }
});

// ---------------------------------------------------------------------------
// Unity v2: the daily special fight's streaks and leaderboard
// ---------------------------------------------------------------------------

/** Anyone can see the leaderboard. The streak and rank need a logged-in player. */
api.get('/v2/daily', async (c) => {
  try {
    const status = await loadDailyStatus(context.userId, Date.now());
    return c.json<V2DailyStatus>(status);
  } catch (error) {
    console.error('Failed to load the v2 daily status:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not load the daily leaderboard' },
      500
    );
  }
});

api.post('/v2/daily/start', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to join the daily leaderboard' },
      401
    );
  }

  try {
    const { runId, day } = await startDailyRun(userId, Date.now());
    return c.json<V2DailyStart>({ type: 'v2-daily-start', runId, day });
  } catch (error) {
    console.error('Failed to start a v2 daily run:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not start the daily fight' },
      500
    );
  }
});

api.post('/v2/daily/result', async (c) => {
  const { userId, username } = context;
  if (!userId || !username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to join the daily leaderboard' },
      401
    );
  }

  const body: unknown = await c.req.json().catch(() => null);
  const result = parseDailyResult(body);
  if (!result) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid daily result' },
      400
    );
  }

  try {
    const now = Date.now();
    const saved = await saveDailyWin({ userId, username }, result, now);
    if (!saved) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'This time is not possible for this run' },
        400
      );
    }
    const status = await loadDailyStatus(userId, now, saved.newBest);
    return c.json<V2DailyStatus>(status);
  } catch (error) {
    console.error('Failed to save a v2 daily win:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not save the daily win' },
      500
    );
  }
});

/** At most this many lines of at most this many characters are logged from one report. */
const LOAD_REPORT_LINES = 40;
const LOAD_REPORT_LINE_LENGTH = 400;

// Diagnostics from the v2 loading screen: what happened while the game was starting and any errors.
// They only go to the app's logs (`npx devvit logs`). Nothing is stored and nothing identifies the player.
api.post('/v2/load-report', async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  const lines =
    typeof body === 'object' && body !== null && 'lines' in body && Array.isArray(body.lines)
      ? body.lines
          .filter((line): line is string => typeof line === 'string')
          .slice(0, LOAD_REPORT_LINES)
          .map((line) => line.slice(0, LOAD_REPORT_LINE_LENGTH))
      : [];
  console.log(`[v2 load report]\n${lines.join('\n')}`);
  return c.json({ status: 'ok' });
});
