import { STAGE_IDS } from '../../shared/progress';
import type { StageId } from '../../shared/progress';
import { WORLD } from './types';
import type { ArenaDef, Direction, Wind } from './types';

export const ARENAS: Record<StageId, ArenaDef> = {
  1: {
    id: 1,
    name: 'Red-Earth Monsoon Akhara',
    texture: 'arena_akhara',
    music: { file: 'arena_akhara', loopSeconds: 115.63 },
    hazard: 'Slick mud: a missed heavy slides you into danger',
    enemy: {
      name: 'Veeran of the Red Earth',
      texture: 'enemy_india',
      health: 85,
      power: 0.75,
      reactionTicks: 22,
      blockChance: 0.22,
      parryChance: 0.03,
      aggression: 0.45,
    },
    traction: 0.1,
    drag: 0.065,
    rain: true,
    whiffSlide: 11,
    archHeight: 0,
    pillars: [],
    wind: false,
    braziers: false,
    colors: {
      skyTop: '#176b87',
      skyBottom: '#ffb26b',
      far: '#2f8f6b',
      near: '#a83b24',
      ground: 0xb5482b,
      groundEdge: 0xff9a5c,
    },
  },
  2: {
    id: 2,
    name: 'Bamboo & Mallakhamb Courtyard',
    texture: 'arena_courtyard',
    music: { file: 'arena_courtyard', loopSeconds: 83.41 },
    hazard: 'Wall-kick off the pillars, or slam your rival into one',
    enemy: {
      name: 'Brother Jian',
      texture: 'enemy_shaolin',
      health: 95,
      power: 0.82,
      reactionTicks: 18,
      blockChance: 0.32,
      parryChance: 0.06,
      aggression: 0.55,
    },
    traction: 0.36,
    drag: 0.12,
    rain: false,
    whiffSlide: 0,
    archHeight: 0,
    pillars: [420, 1180],
    wind: false,
    braziers: false,
    colors: {
      skyTop: '#38bdf8',
      skyBottom: '#fef3a0',
      far: '#4ade80',
      near: '#15803d',
      ground: 0xd9a860,
      groundEdge: 0xffe1a1,
    },
  },
  3: {
    id: 3,
    name: 'Rain-Slicked Kyoto Temple Bridge',
    texture: 'arena_kyoto',
    music: { file: 'arena_kyoto', loopSeconds: 59.077 },
    hazard: 'Knock your rival downhill to stun them',
    enemy: {
      name: 'Akane of the Bridge',
      texture: 'enemy_samurai',
      health: 105,
      power: 0.9,
      reactionTicks: 15,
      blockChance: 0.36,
      parryChance: 0.12,
      aggression: 0.58,
    },
    traction: 0.24,
    drag: 0.09,
    rain: true,
    whiffSlide: 0,
    archHeight: 130,
    pillars: [],
    wind: false,
    braziers: false,
    colors: {
      skyTop: '#4c3fa8',
      skyBottom: '#ff9ac1',
      far: '#7c5cc4',
      near: '#d92d4a',
      ground: 0xb3263e,
      groundEdge: 0xffb0a0,
    },
  },
  4: {
    id: 4,
    name: 'Wind-Swept Fort Ramparts',
    texture: 'arena_ramparts',
    music: { file: 'arena_ramparts', loopSeconds: 64 },
    hazard: 'Gusts push jumpers and change heavy swings',
    enemy: {
      name: 'Sir Aldric',
      texture: 'enemy_knight',
      health: 120,
      power: 0.92,
      reactionTicks: 15,
      blockChance: 0.4,
      parryChance: 0.08,
      aggression: 0.58,
    },
    traction: 0.36,
    drag: 0.13,
    rain: false,
    whiffSlide: 0,
    archHeight: 0,
    pillars: [],
    wind: true,
    braziers: false,
    colors: {
      skyTop: '#2563eb',
      skyBottom: '#ffd166',
      far: '#8d7bd1',
      near: '#c9793f',
      ground: 0xb78350,
      groundEdge: 0xffdc9a,
    },
  },
  5: {
    id: 5,
    name: 'Torchlit Sanctum',
    texture: 'arena_sanctum',
    music: { file: 'arena_sanctum', loopSeconds: 108 },
    hazard: 'Being knocked into the border braziers scorches your Grip',
    enemy: {
      name: 'The Grandmaster',
      texture: 'enemy_grandmaster',
      health: 135,
      power: 1,
      reactionTicks: 12,
      blockChance: 0.44,
      parryChance: 0.16,
      aggression: 0.64,
    },
    traction: 0.36,
    drag: 0.11,
    rain: false,
    whiffSlide: 0,
    archHeight: 0,
    pillars: [],
    wind: false,
    braziers: true,
    colors: {
      skyTop: '#3b0f6b',
      skyBottom: '#f0563a',
      far: '#7a2b8f',
      near: '#4a1650',
      ground: 0x7d2f5d,
      groundEdge: 0xffb03a,
    },
  },
};

export const ARENA_LIST = STAGE_IDS.map((id) => ARENAS[id]);

const HALF_WIDTH = WORLD.width / 2;

export const groundYAt = (arena: ArenaDef, x: number) => {
  const offset = (x - HALF_WIDTH) / HALF_WIDTH;
  return WORLD.groundY - arena.archHeight * Math.max(0, 1 - offset * offset);
};

/** Ground slope in y per x. Positive means the ground falls away to the right. */
export const slopeAt = (arena: ArenaDef, x: number) =>
  (2 * arena.archHeight * (x - HALF_WIDTH)) / (HALF_WIDTH * HALF_WIDTH);

export const DOWNHILL_MIN_SLOPE = 0.06;

export const isKnockedDownhill = (arena: ArenaDef, x: number, vx: number) => {
  const slope = slopeAt(arena, x);
  return (
    Math.abs(slope) >= DOWNHILL_MIN_SLOPE && slope * vx > 0 && Math.abs(vx) > 3
  );
};

/** The pillar crossed or touched when moving from one x to another, if any. */
export const pillarHit = (
  arena: ArenaDef,
  fromX: number,
  toX: number,
  halfWidth: number
) =>
  arena.pillars.find((pillar) =>
    toX > fromX
      ? fromX < pillar && toX + halfWidth >= pillar
      : fromX > pillar && toX - halfWidth <= pillar
  );

export const BRAZIER_ZONE = 150;

export const isInBrazier = (arena: ArenaDef, x: number) =>
  arena.braziers && (x < BRAZIER_ZONE || x > WORLD.width - BRAZIER_ZONE);

const WIND_CALM = 300;
const WIND_WARNING = 60;
const WIND_GUST = 130;
const WIND_CYCLE = WIND_CALM + WIND_WARNING + WIND_GUST;

export const windAt = (arena: ArenaDef, tick: number): Wind => {
  if (!arena.wind) return { active: 0, warning: 0 };
  const direction: Direction = Math.floor(tick / WIND_CYCLE) % 2 === 0 ? 1 : -1;
  const time = tick % WIND_CYCLE;
  if (time < WIND_CALM) return { active: 0, warning: 0 };
  if (time < WIND_CALM + WIND_WARNING) return { active: 0, warning: direction };
  return { active: direction, warning: 0 };
};
