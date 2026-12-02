import type * as Phaser from 'phaser';
import { isWeaponId } from '../../shared/progress';
import type { WeaponId } from '../../shared/progress';
import { ARENA_LIST } from './arenas';
import { PLAYER_TEXTURES } from './assets';
import type { ImageAsset } from './assets';
import { POSES, POSE_CANVAS } from './poses';
import type { Point, Pose, PoseName } from './poses';
import type { ArenaDef } from './types';
import { WEAPONS } from './weapons';

type Ctx = CanvasRenderingContext2D;

const INK = '#241632';

const limb = (ctx: Ctx, points: Point[], width: number, color: string) => {
  const trace = () => {
    ctx.beginPath();
    points.forEach(([x, y], index) =>
      index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    );
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 8;
  trace();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  trace();
};

const shape = (ctx: Ctx, points: Point[], color: string) => {
  ctx.beginPath();
  points.forEach(([x, y], index) =>
    index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
  );
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();
};

const disc = (
  ctx: Ctx,
  x: number,
  y: number,
  radius: number,
  color: string
) => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
};

// ---------------------------------------------------------------- Fighters

type Headgear = 'band' | 'turban' | 'beads' | 'kabuto' | 'helm' | 'crown';
type Outfit = {
  skin: string;
  top: string;
  legs: string;
  accent: string;
  headgear: Headgear;
};

const PLAYER_OUTFIT: Outfit = {
  skin: '#c98552',
  top: '#12b5b0',
  legs: '#f7f0dc',
  accent: '#ff7a1a',
  headgear: 'band',
};

const OUTFITS = new Map<string, Outfit>([
  [
    'enemy_india',
    {
      skin: '#9c5f38',
      top: '#e0533d',
      legs: '#ffe9b8',
      accent: '#ffb703',
      headgear: 'turban',
    },
  ],
  [
    'enemy_shaolin',
    {
      skin: '#e8b27d',
      top: '#ff9f1c',
      legs: '#d9480f',
      accent: '#7f1d1d',
      headgear: 'beads',
    },
  ],
  [
    'enemy_samurai',
    {
      skin: '#efc49a',
      top: '#5b3fd1',
      legs: '#2b2560',
      accent: '#ff4d7d',
      headgear: 'kabuto',
    },
  ],
  [
    'enemy_knight',
    {
      skin: '#dfe7f2',
      top: '#93a8c4',
      legs: '#5f7698',
      accent: '#2f6bff',
      headgear: 'helm',
    },
  ],
  [
    'enemy_grandmaster',
    {
      skin: '#b87848',
      top: '#8e1849',
      legs: '#3d1247',
      accent: '#ffd23f',
      headgear: 'crown',
    },
  ],
]);

const drawHead = (ctx: Ctx, x: number, y: number, outfit: Outfit) => {
  disc(ctx, x, y, 27, outfit.skin);
  if (outfit.headgear !== 'helm') {
    ctx.fillStyle = INK;
    ctx.fillRect(x + 8, y - 4, 5, 8);
    ctx.fillRect(x + 19, y - 4, 4, 8);
  }
  switch (outfit.headgear) {
    case 'band':
      disc(ctx, x - 12, y - 30, 10, INK);
      limb(
        ctx,
        [
          [x - 24, y - 13],
          [x + 24, y - 13],
        ],
        8,
        outfit.accent
      );
      limb(
        ctx,
        [
          [x - 25, y - 11],
          [x - 50, y + 4],
        ],
        5,
        outfit.accent
      );
      break;
    case 'turban':
      limb(
        ctx,
        [
          [x - 22, y - 18],
          [x + 22, y - 20],
        ],
        22,
        outfit.accent
      );
      disc(ctx, x + 12, y - 22, 6, outfit.top);
      break;
    case 'beads':
      for (let i = -2; i <= 2; i++)
        disc(ctx, x + i * 12, y + 34 - Math.abs(i) * 4, 6, outfit.accent);
      break;
    case 'kabuto':
      shape(
        ctx,
        [
          [x - 38, y + 4],
          [x - 25, y - 26],
          [x, y - 36],
          [x + 26, y - 24],
          [x + 34, y - 6],
        ],
        outfit.top
      );
      limb(
        ctx,
        [
          [x + 6, y - 28],
          [x + 22, y - 54],
        ],
        5,
        outfit.accent
      );
      limb(
        ctx,
        [
          [x + 2, y - 28],
          [x - 14, y - 54],
        ],
        5,
        outfit.accent
      );
      break;
    case 'helm':
      shape(
        ctx,
        [
          [x - 28, y + 26],
          [x - 28, y - 18],
          [x, y - 34],
          [x + 29, y - 16],
          [x + 29, y + 26],
        ],
        outfit.top
      );
      ctx.fillStyle = INK;
      ctx.fillRect(x - 2, y - 7, 30, 8);
      limb(
        ctx,
        [
          [x - 4, y - 36],
          [x - 36, y - 40],
        ],
        10,
        outfit.accent
      );
      break;
    case 'crown':
      shape(
        ctx,
        [
          [x - 27, y - 10],
          [x - 32, y - 42],
          [x - 13, y - 26],
          [x, y - 48],
          [x + 13, y - 26],
          [x + 32, y - 42],
          [x + 27, y - 10],
        ],
        outfit.accent
      );
      shape(
        ctx,
        [
          [x + 2, y + 16],
          [x + 28, y + 14],
          [x + 14, y + 48],
        ],
        '#f3ead8'
      );
      break;
  }
};

const drawFighter = (ctx: Ctx, character: string, pose: Pose) => {
  const outfit = OUTFITS.get(character) ?? PLAYER_OUTFIT;
  const [neckX, neckY] = pose.neck;
  const [hipX, hipY] = pose.hip;
  const armored = outfit.headgear === 'helm';
  const sleeve =
    armored || outfit.headgear === 'kabuto' ? outfit.top : outfit.skin;

  // The torso follows the spine, so it also works for low and lying poses.
  const length = Math.hypot(hipX - neckX, hipY - neckY);
  const downX = (hipX - neckX) / length;
  const downY = (hipY - neckY) / length;
  const from =
    (x: number, y: number) =>
    (across: number, down: number): Point => [
      x + across * downY + down * downX,
      y - across * downX + down * downY,
    ];
  const neck = from(neckX, neckY);
  const hip = from(hipX, hipY);

  limb(ctx, [neck(-12, 14), ...pose.backArm], 17, sleeve);
  limb(ctx, [hip(-10, 0), ...pose.backLeg], 27, outfit.legs);
  limb(ctx, [hip(10, 0), ...pose.frontLeg], 27, outfit.legs);
  shape(
    ctx,
    [neck(-34, 2), neck(34, 2), hip(27, 12), hip(-27, 12)],
    outfit.top
  );
  limb(ctx, [neck(22, 10), hip(-18, -6)], 7, outfit.accent);
  limb(ctx, [hip(-24, 4), hip(24, 4)], 12, outfit.accent);
  limb(
    ctx,
    [hip(-20, 8), [hipX - 46, Math.min(hipY + 46, 308)]],
    8,
    outfit.accent
  );

  ctx.save();
  ctx.translate(pose.head[0], pose.head[1]);
  // The head stays level unless the fighter is lying down.
  if (downY < 0.4) ctx.rotate(-Math.PI / 2);
  drawHead(ctx, 0, 0, outfit);
  ctx.restore();

  limb(ctx, [neck(18, 16), ...pose.frontArm], 19, sleeve);
  disc(ctx, pose.frontArm[1][0], pose.frontArm[1][1], 12, outfit.accent);
};

// ----------------------------------------------------------------- Weapons

/** Weapons point right, with the handle on the left and the middle at y = 48. */
const drawWeapon = (ctx: Ctx, id: WeaponId) => {
  const { color } = WEAPONS[id].art;
  const wrap = '#8c4a2f';
  switch (id) {
    case 'unarmed':
      disc(ctx, 48, 48, 36, color);
      for (const x of [30, 46, 62])
        limb(
          ctx,
          [
            [x, 28],
            [x + 6, 68],
          ],
          5,
          '#ffffff'
        );
      break;
    case 'lathi':
      limb(
        ctx,
        [
          [14, 48],
          [306, 48],
        ],
        10,
        color
      );
      for (const x of [60, 125, 195, 260])
        limb(
          ctx,
          [
            [x, 43],
            [x, 53],
          ],
          4,
          wrap
        );
      break;
    case 'katar':
      limb(
        ctx,
        [
          [22, 20],
          [100, 20],
        ],
        9,
        wrap
      );
      limb(
        ctx,
        [
          [22, 76],
          [100, 76],
        ],
        9,
        wrap
      );
      limb(
        ctx,
        [
          [52, 22],
          [52, 74],
        ],
        11,
        '#ffd166'
      );
      shape(
        ctx,
        [
          [100, 10],
          [310, 48],
          [100, 86],
        ],
        color
      );
      break;
    case 'katana':
      shape(
        ctx,
        [
          [78, 42],
          [190, 36],
          [308, 22],
          [290, 46],
          [190, 56],
          [78, 56],
        ],
        color
      );
      limb(
        ctx,
        [
          [14, 50],
          [72, 49],
        ],
        11,
        wrap
      );
      limb(
        ctx,
        [
          [78, 32],
          [78, 66],
        ],
        8,
        '#ffd166'
      );
      break;
    case 'escrima':
      limb(
        ctx,
        [
          [24, 70],
          [280, 16],
        ],
        13,
        '#b87436'
      );
      limb(
        ctx,
        [
          [18, 48],
          [300, 52],
        ],
        15,
        color
      );
      limb(
        ctx,
        [
          [18, 48],
          [76, 49],
        ],
        15,
        '#d62828'
      );
      break;
    case 'warhammer':
      limb(
        ctx,
        [
          [14, 48],
          [270, 48],
        ],
        11,
        wrap
      );
      shape(
        ctx,
        [
          [232, 6],
          [292, 6],
          [300, 20],
          [300, 76],
          [292, 90],
          [232, 90],
        ],
        color
      );
      limb(
        ctx,
        [
          [262, 18],
          [262, 78],
        ],
        8,
        '#ffd166'
      );
      break;
    case 'naginata':
      limb(
        ctx,
        [
          [12, 50],
          [222, 50],
        ],
        8,
        '#c44536'
      );
      limb(
        ctx,
        [
          [220, 36],
          [220, 62],
        ],
        7,
        '#ffd166'
      );
      shape(
        ctx,
        [
          [224, 42],
          [276, 34],
          [310, 10],
          [300, 46],
          [270, 60],
          [224, 58],
        ],
        color
      );
      break;
    case 'gada':
      limb(
        ctx,
        [
          [14, 48],
          [224, 48],
        ],
        11,
        wrap
      );
      limb(
        ctx,
        [
          [222, 32],
          [222, 64],
        ],
        8,
        '#fff1c4'
      );
      disc(ctx, 262, 48, 38, color);
      limb(
        ctx,
        [
          [250, 18],
          [250, 78],
        ],
        5,
        '#fff1c4'
      );
      limb(
        ctx,
        [
          [274, 18],
          [274, 78],
        ],
        5,
        '#fff1c4'
      );
      limb(
        ctx,
        [
          [302, 48],
          [308, 48],
        ],
        8,
        '#fff1c4'
      );
      break;
    case 'knuckles':
      limb(
        ctx,
        [
          [22, 28],
          [22, 68],
        ],
        11,
        wrap
      );
      limb(
        ctx,
        [
          [22, 22],
          [48, 18],
        ],
        8,
        color
      );
      limb(
        ctx,
        [
          [22, 74],
          [48, 78],
        ],
        8,
        color
      );
      for (const y of [18, 38, 58, 78])
        shape(
          ctx,
          [
            [50, y - 9],
            [88, y],
            [50, y + 9],
          ],
          color
        );
      limb(
        ctx,
        [
          [48, 16],
          [48, 80],
        ],
        11,
        color
      );
      break;
    case 'talwar':
      shape(
        ctx,
        [
          [84, 42],
          [200, 46],
          [308, 14],
          [298, 38],
          [206, 64],
          [84, 58],
        ],
        color
      );
      disc(ctx, 22, 50, 14, '#ffd166');
      limb(
        ctx,
        [
          [38, 50],
          [74, 50],
        ],
        11,
        '#ffd166'
      );
      limb(
        ctx,
        [
          [82, 32],
          [82, 68],
        ],
        8,
        '#ffd166'
      );
      break;
    case 'sai':
      limb(
        ctx,
        [
          [92, 48],
          [108, 22],
          [160, 16],
        ],
        8,
        color
      );
      limb(
        ctx,
        [
          [92, 48],
          [108, 74],
          [160, 80],
        ],
        8,
        color
      );
      limb(
        ctx,
        [
          [84, 48],
          [306, 48],
        ],
        9,
        color
      );
      limb(
        ctx,
        [
          [16, 48],
          [82, 48],
        ],
        12,
        '#d62828'
      );
      break;
    case 'tonfa':
      limb(
        ctx,
        [
          [90, 58],
          [90, 18],
        ],
        13,
        wrap
      );
      limb(
        ctx,
        [
          [18, 64],
          [300, 64],
        ],
        18,
        color
      );
      break;
    case 'nunchaku':
      limb(
        ctx,
        [
          [16, 48],
          [128, 48],
        ],
        15,
        color
      );
      for (const x of [146, 160, 174]) disc(ctx, x, 49, 6, '#dfe6ee');
      limb(
        ctx,
        [
          [192, 48],
          [304, 44],
        ],
        15,
        color
      );
      break;
    case 'kama':
      limb(
        ctx,
        [
          [14, 60],
          [262, 60],
        ],
        12,
        wrap
      );
      shape(
        ctx,
        [
          [236, 56],
          [252, 24],
          [308, 6],
          [282, 34],
          [268, 58],
        ],
        color
      );
      break;
    case 'spear':
      limb(
        ctx,
        [
          [10, 48],
          [250, 48],
        ],
        8,
        wrap
      );
      shape(
        ctx,
        [
          [248, 48],
          [266, 28],
          [312, 48],
          [266, 68],
        ],
        color
      );
      limb(
        ctx,
        [
          [246, 36],
          [246, 60],
        ],
        8,
        '#d62828'
      );
      break;
    case 'tabar':
      limb(
        ctx,
        [
          [14, 40],
          [300, 40],
        ],
        11,
        wrap
      );
      shape(
        ctx,
        [
          [244, 44],
          [222, 86],
          [262, 92],
          [306, 84],
          [286, 44],
        ],
        color
      );
      shape(
        ctx,
        [
          [252, 34],
          [266, 8],
          [280, 34],
        ],
        color
      );
      break;
    case 'kukri':
      shape(
        ctx,
        [
          [94, 30],
          [176, 24],
          [248, 42],
          [308, 84],
          [254, 88],
          [206, 68],
          [166, 50],
          [94, 54],
        ],
        color
      );
      limb(
        ctx,
        [
          [18, 46],
          [84, 43],
        ],
        14,
        wrap
      );
      break;
    case 'chakram':
      for (const [width, stroke] of [
        [22, INK],
        [14, color],
      ] as const) {
        ctx.beginPath();
        ctx.arc(48, 48, 33, 0, Math.PI * 2);
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
      break;
    case 'biao':
      limb(
        ctx,
        [
          [10, 30],
          [78, 46],
        ],
        14,
        '#d62828'
      );
      limb(
        ctx,
        [
          [8, 66],
          [78, 50],
        ],
        14,
        '#d62828'
      );
      limb(
        ctx,
        [
          [76, 48],
          [196, 48],
        ],
        18,
        wrap
      );
      shape(
        ctx,
        [
          [190, 18],
          [312, 48],
          [190, 78],
        ],
        color
      );
      break;
    case 'shuriken':
      shape(
        ctx,
        [
          [48, 4],
          [58, 38],
          [92, 48],
          [58, 58],
          [48, 92],
          [38, 58],
          [4, 48],
          [38, 38],
        ],
        color
      );
      disc(ctx, 48, 48, 7, INK);
      break;
    case 'francisca':
      limb(
        ctx,
        [
          [14, 44],
          [270, 34],
        ],
        13,
        wrap
      );
      shape(
        ctx,
        [
          [232, 26],
          [272, 22],
          [312, 10],
          [306, 88],
          [262, 60],
          [234, 54],
        ],
        color
      );
      break;
    case 'javelin':
      limb(
        ctx,
        [
          [10, 48],
          [268, 48],
        ],
        7,
        '#c9965a'
      );
      limb(
        ctx,
        [
          [96, 48],
          [136, 48],
        ],
        10,
        '#1f9d8f'
      );
      shape(
        ctx,
        [
          [264, 38],
          [314, 48],
          [264, 58],
        ],
        color
      );
      break;
    case 'urumi':
      for (const bend of [-30, 0, 30]) {
        const points: Point[] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          points.push([
            52 + t * 252,
            48 + Math.sin(t * Math.PI * 2.4) * 13 * t + bend * t,
          ]);
        }
        limb(ctx, points, 4, color);
      }
      limb(
        ctx,
        [
          [14, 48],
          [48, 48],
        ],
        14,
        '#ffd166'
      );
      break;
  }
};

// ------------------------------------------------------------------ Arenas

const ARENA_W = 1280;
const ARENA_H = 800;
/** Where the floor starts. Matches WORLD.groundY in the visible world. */
const HORIZON = 680;

const drawBackdrop = (ctx: Ctx, { id, colors }: ArenaDef) => {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, colors.skyTop);
  sky.addColorStop(1, colors.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  ctx.fillStyle = 'rgba(255, 244, 190, 0.75)';
  ctx.beginPath();
  ctx.arc(id % 2 ? 930 : 350, 300, 88, 0, Math.PI * 2);
  ctx.fill();

  const hills = (
    base: number,
    height: number,
    color: string,
    alpha: number
  ) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, ARENA_H);
    for (let x = 0; x <= ARENA_W; x += 16) {
      const wave = Math.sin(x / 150 + id) + 0.5 * Math.sin(x / 67 + id * 2);
      ctx.lineTo(x, base - wave * height);
    }
    ctx.lineTo(ARENA_W, ARENA_H);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  hills(500, 45, colors.far, 0.55);
  hills(580, 28, colors.far, 0.95);

  ctx.fillStyle = colors.near;
  const block = (x: number, y: number, w: number, h = HORIZON - y) =>
    ctx.fillRect(x, y, w, h);
  const roof = (x: number, y: number, half: number) => {
    ctx.beginPath();
    ctx.moveTo(x - half, y);
    ctx.quadraticCurveTo(x - half * 0.4, y - 14, x, y - 62);
    ctx.quadraticCurveTo(x + half * 0.4, y - 14, x + half, y);
    ctx.fill();
  };

  switch (id) {
    case 1:
      for (const x of [130, 420, 860, 1150]) {
        block(x - 12, 440, 24);
        roof(x, 446, 150);
      }
      break;
    case 2:
      for (let x = 24; x < ARENA_W; x += 74) {
        const top = 180 + ((x * 37) % 190);
        block(x, top, 15);
        for (let y = top + 40; y < HORIZON; y += 70) {
          ctx.beginPath();
          ctx.ellipse(x + 34, y, 30, 8, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 3:
      for (const x of [290, 990]) {
        block(x - 92, 350, 22);
        block(x + 70, 350, 22);
        block(x - 130, 400, 260, 16);
        roof(x, 358, 165);
      }
      break;
    case 4:
      block(0, 540, ARENA_W);
      for (let x = 0; x < ARENA_W; x += 92) block(x, 494, 54, 60);
      for (const x of [110, 1060]) {
        block(x, 300, 120);
        for (let i = 0; i < 3; i++) block(x + i * 46, 272, 28, 40);
      }
      break;
    case 5:
      for (let x = 60; x < ARENA_W; x += 230) {
        block(x, 160, 62);
        block(x - 18, 140, 98, 30);
        block(x - 18, 640, 98, 40);
      }
      for (let x = 206; x < ARENA_W; x += 230) {
        const glow = ctx.createRadialGradient(x, 410, 4, x, 410, 105);
        glow.addColorStop(0, 'rgba(255, 226, 110, 0.95)');
        glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 105, 305, 210, 210);
      }
      break;
  }
  ctx.fillStyle = colors.near;
  ctx.fillRect(0, HORIZON, ARENA_W, ARENA_H - HORIZON);
};

// ---------------------------------------------------------------- Textures

const addCanvas = (
  textures: Phaser.Textures.TextureManager,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void
) => {
  if (textures.exists(key)) return;
  const texture = textures.createCanvas(key, width, height);
  if (!texture) return;
  draw(texture.getContext());
  texture.refresh();
};

const BASE_POSES = new Map<string, readonly [character: string, pose: Pose]>([
  [PLAYER_TEXTURES.attack, ['player', POSES.attack]],
  [PLAYER_TEXTURES.block, ['player', POSES.block]],
  [PLAYER_TEXTURES.hurt, ['player', POSES.hurt]],
]);

const addFighter = (
  textures: Phaser.Textures.TextureManager,
  key: string,
  character: string,
  pose: Pose
) =>
  addCanvas(textures, key, POSE_CANVAS, POSE_CANVAS, (ctx) =>
    drawFighter(ctx, character, pose)
  );

export const createPosePlaceholder = (
  textures: Phaser.Textures.TextureManager,
  character: string,
  name: PoseName
) => addFighter(textures, `${character}_${name}`, character, POSES[name]);

const SQUARE_WEAPONS = new Set<string>([
  'unarmed',
  'knuckles',
  'chakram',
  'shuriken',
]);

/** Draws stand-in art under the key of a PNG that could not be loaded. */
export const createPlaceholder = (
  textures: Phaser.Textures.TextureManager,
  { key, folder }: ImageAsset
) => {
  if (folder === 'fighters') {
    const [character, pose] = BASE_POSES.get(key) ?? [key, POSES.idle];
    addFighter(textures, key, character, pose);
  } else if (folder === 'weapons') {
    if (isWeaponId(key))
      addCanvas(textures, key, SQUARE_WEAPONS.has(key) ? 96 : 320, 96, (ctx) =>
        drawWeapon(ctx, key)
      );
  } else {
    const arena = ARENA_LIST.find(({ texture }) => texture === key);
    if (arena)
      addCanvas(textures, key, ARENA_W, ARENA_H, (ctx) =>
        drawBackdrop(ctx, arena)
      );
  }
};

/** Small particle textures, always drawn in code. */
export const createEffectTextures = (
  textures: Phaser.Textures.TextureManager
) => {
  addCanvas(textures, 'fx_spark', 32, 32, (ctx) => {
    const glow = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
    glow.addColorStop(0.35, 'rgba(255, 255, 255, 0.8)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 32, 32);
  });
  addCanvas(textures, 'fx_rain', 4, 28, (ctx) => {
    ctx.fillStyle = '#d6f4ff';
    ctx.fillRect(1, 0, 2, 28);
  });
  addCanvas(textures, 'fx_arrow', 84, 16, (ctx) => {
    ctx.fillStyle = '#241632';
    ctx.fillRect(4, 5, 66, 6);
    ctx.fillStyle = '#e0a458';
    ctx.fillRect(6, 7, 62, 2);
    ctx.fillStyle = '#ff5a3c';
    ctx.fillRect(2, 1, 16, 5);
    ctx.fillRect(2, 10, 16, 5);
    ctx.fillStyle = '#fff6df';
    ctx.beginPath();
    ctx.moveTo(84, 8);
    ctx.lineTo(66, 1);
    ctx.lineTo(66, 15);
    ctx.fill();
  });
  addCanvas(textures, 'fx_wind', 80, 4, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 1, 80, 2);
  });
};
