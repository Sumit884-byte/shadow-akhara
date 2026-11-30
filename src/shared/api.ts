import type { SurvivorBoards } from './survivor';
import type { Progress } from './progress';

export type InitResponse = {
  type: 'init';
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: 'increment';
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: 'decrement';
  postId: string;
  count: number;
};

export type ProgressResponse = {
  type: 'progress';
  progress: Progress;
  /** Server time, so a wrong device clock cannot change the daily challenge. */
  now: number;
  /** How many players here have cleared today's challenge. */
  dailyClears: number;
};

export type SurvivorStartResponse = {
  type: 'survivor-start';
  runId: string;
};

export type SurvivorBoardsResponse = {
  type: 'survivor-boards';
  boards: SurvivorBoards;
};
