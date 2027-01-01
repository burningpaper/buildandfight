/** Robot Factory: a riveted wall with furnaces in it, turning gears, a ladle pouring hot metal, and a line of half-made robots going under little presses. */
import type { Texture } from 'pixi.js';
import type { LiveLayer } from '../../live.ts';
import { TAU, hash, wrap } from '../../noise.ts';
import { ARTBOARD_HEIGHT, TILE, dot, everywhere, fade, line, oval, paint, poly, type Ctx } from '../../paint.ts';
import { passing, type LivingScene, type SceneSet } from '../../scene.ts';

const { sin, cos, abs, max, PI } = Math;

const WALL_PACE = 0.05;
const GEAR_PACE = 0.08;
const LADLE_PACE = 0.1;
const LINE_PACE = 0.16;

/** A furnace in the wall every so far, px. Goes into TILE. */
const FURNACE_EVERY = 420;
const PANEL = { wide: 168, tall: 96 } as const;

/** Gear pictures: how big, how many teeth, and two colours. */
const GEARS = [[92, 16, '#4c5780', '#3f4a70'], [62, 12, '#9a713a', '#83602f'], [44, 10, '#4f7685', '#416371'], [120, 20, '#3b456c', '#303a5e']] as const;
/** Which picture, where, and how fast it turns. */
const TURNING = [[3, 110, 440, 0.25], [0, 278, 360, -0.52], [1, 408, 436, 0.78], [2, 722, 436, -0.95], [0, 838, 372, 0.48], [3, 1010, 420, -0.2], [1, 1290, 400, 0.7], [0, 1420, 350, -0.45]] as const;

/** The line of robot parts at the back: where it runs, and how far down its little presses come. */
const LINE = { y: 500, speed: 46, every: 110, press: 420, drop: 110 } as const;

function panels(g: Ctx): void {
  g.fillStyle = fade(g, 0, ARTBOARD_HEIGHT, '#232a4a', '#3b3f6a', '#5a4058');
  g.fillRect(0, 0, TILE, ARTBOARD_HEIGHT);
  everywhere(g, () => {
    for (let row = 0; row * PANEL.tall < ARTBOARD_HEIGHT; row++) {
      for (let x = row % 2 ? PANEL.wide / 2 : 0; x < TILE; x += PANEL.wide) panel(g, x, row * PANEL.tall);
    }
  });
}

function panel(g: Ctx, x: number, y: number): void {
  g.strokeStyle = 'rgba(0,0,20,.3)';
  g.lineWidth = 3;
  g.strokeRect(x, y, PANEL.wide, PANEL.tall);
  for (const px of [9, PANEL.wide - 9]) for (const py of [9, PANEL.tall - 9]) dot(g, x + px, y + py, 3, 'rgba(190,205,255,.3)');
}

function furnace(g: Ctx, x: number): void {
  g.fillStyle = '#151a33';
  g.fillRect(x - 60, 150, 120, 170);
  for (let slat = 0; slat < 9; slat++) {
    g.fillStyle = `rgba(255,170,90,${0.1 + 0.03 * slat})`;
    g.fillRect(x - 54, 156 + slat * 18, 108, 11);
  }
}

function pipe(g: Ctx, y: number, wide: number, colour: string): void {
  line(g, [[-40, y], [TILE + 40, y]], '#1a1f38', wide + 7);
  line(g, [[-40, y], [TILE + 40, y]], colour, wide);
  line(g, [[-40, y - wide * 0.25], [TILE + 40, y - wide * 0.25]], 'rgba(255,255,255,.3)', wide * 0.2);
  g.fillStyle = '#39436a';
  for (let x = 60; x < TILE; x += TILE / 8) g.fillRect(x, y - wide * 0.75, 16, wide * 1.5);
}

function wall(g: Ctx): void {
  panels(g);
  for (let x = FURNACE_EVERY / 2; x < TILE; x += FURNACE_EVERY) furnace(g, x);
  pipe(g, 40, 24, '#7d8ab8');
  pipe(g, 92, 17, '#c0793a');
  pipe(g, 128, 13, '#5f9a8a');
}

/** The machines' feet, along the bottom. */
function floor(g: Ctx): void {
  g.fillStyle = fade(g, 690, ARTBOARD_HEIGHT, '#1c2140', '#0f1228');
  g.fillRect(0, 700, TILE, ARTBOARD_HEIGHT - 700);
  g.fillStyle = 'rgba(120,135,190,.13)';
  for (let x = 6; x < TILE; x += 70) g.fillRect(x, 724, 54, 90);
}

function gear(r: number, teeth: number, rim: string, face: string): Texture {
  const size = gearSize(r);
  return paint(size, size, (g) => {
    g.translate(size / 2, size / 2);
    g.fillStyle = rim;
    g.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const out = i % 4 < 2 ? r + 11 : r - 5;
      const turn = ((i + (i % 2 === 0 ? 0.2 : -0.2)) / (teeth * 4)) * TAU;
      g.lineTo(cos(turn) * out, sin(turn) * out);
    }
    g.fill();
    dot(g, 0, 0, r * 0.8, face);
    for (let i = 0; i < 6; i++) dot(g, cos((i / 6) * TAU) * r * 0.5, sin((i / 6) * TAU) * r * 0.5, r * 0.17, '#1a1e33');
    dot(g, 0, 0, r * 0.24, rim);
    dot(g, 0, 0, r * 0.12, '#1a1e33');
  });
}
const gearSize = (r: number): number => r * 2 + 30;

/** What comes along the line: a head, a wheel, a body and a pair of legs. */
const ROBOT_BITS: ((g: Ctx) => void)[] = [
  (g) => {
    oval(g, 0, 0, 24, 20, '#7f8db0');
    dot(g, -8, -3, 5, '#c04a5a');
    dot(g, 8, -3, 5, '#c04a5a');
    g.fillStyle = '#2b3350';
    g.fillRect(-12, 8, 24, 5);
  },
  (g) => {
    dot(g, 0, 2, 19, '#222840');
    dot(g, 0, 2, 10, '#97a1bb');
  },
  (g) => {
    g.fillStyle = '#a98236';
    g.fillRect(-22, -15, 44, 34);
    g.fillStyle = '#6f5320';
    g.fillRect(-22, 10, 44, 9);
    dot(g, 0, -2, 7, '#3c4458');
  },
  (g) => {
    line(g, [[-20, 10], [0, -12], [20, 10]], '#707b9a', 11);
    dot(g, 0, -12, 9, '#b8963e');
  },
];

/** A little press of the line's. Duller than the real ones, so nobody takes it for one that can hit them. */
function smallPress(g: Ctx): void {
  g.fillStyle = '#3d4770';
  g.fillRect(48, 0, 20, 160);
  g.fillStyle = '#5d6690';
  g.fillRect(12, 150, 92, 30);
  for (let i = 0; i < 4; i++) poly(g, [[16 + i * 22, 180], [26 + i * 22, 168], [36 + i * 22, 168], [26 + i * 22, 180]], '#2b3152');
}

/** Everything that's painted once. */
const pictures = (set: SceneSet) => ({
  gears: GEARS.map(([r, teeth, rim, face]) => set.keep(gear(r, teeth, rim, face))),
  bits: ROBOT_BITS.map((draw) => set.keep(paint(60, 50, (g) => {
    g.translate(30, 26);
    draw(g);
  }))),
  press: set.keep(paint(116, 182, smallPress)),
});
type Pictures = ReturnType<typeof pictures>;

/** Each thing's place on one tile, and on the next one along: `passing` brings things round every other tile. */
const onBothTiles = (x: number): number[] => [x, x + TILE];

function furnaceGlows(live: LiveLayer, t: number, scroll: number): void {
  for (let i = 0; i < (TILE * 2) / FURNACE_EVERY; i++) {
    live.glow(passing((i + 0.5) * FURNACE_EVERY, WALL_PACE, scroll), 236, 170, 0xff9646, 0.22 + 0.1 * sin(t * 2 + i));
  }
}

function turnGears(live: LiveLayer, { gears }: Pictures, t: number, scroll: number): void {
  TURNING.forEach(([which, at, y, speed], i) => {
    const size = gearSize(GEARS[which][0]);
    for (const x of onBothTiles(at)) live.stamp(gears[which]!, passing(x, GEAR_PACE, scroll), y, size, size, 1, 0xffffff, t * speed + i * 0.13);
  });
}

/** A ladle tipping hot metal into a trough, with sparks. */
function ladle(live: LiveLayer, t: number, x: number): void {
  const pour = x + 44 + sin(t * 7) * 2;
  live.glow(x + 44, 290, 150, 0xff9632, 0.5);
  live.line([[x, 118], [x, 178]], 0x8b96b4, 6);
  const tip = 0.28 + sin(t * 0.5) * 0.1;
  const turned = (px: number, py: number) => [x + px * cos(tip) - py * sin(tip), 178 + px * sin(tip) + py * cos(tip)] as const;
  live.g.poly([turned(-48, 0), turned(48, 0), turned(36, 62), turned(-36, 62)].flat()).fill(0x39436a);
  live.line([turned(-42, 0), turned(42, 0)], 0xffb03a, 7);
  live.line([[x + 44, 196], [pour, 372]], 0xff8a2f, 15);
  live.line([[x + 44, 196], [pour, 372]], 0xffe27a, 6);
  live.g.rect(x - 20, 366, 128, 42).fill(0x39436a);
  live.g.rect(x - 12, 366, 112, 7).fill(0xffc24a);
  for (let i = 0; i < 12; i++) {
    const u = (t * 1.3 + hash(i)) % 1;
    live.dot(x + 44 + (hash(i + 4) - 0.5) * 182 * u, 366 - sin(u * PI) * 52 * hash(i + 8), 3 * (1 - u) + 1, 0xffd35a);
  }
}

/** How far down a little press is, 0 to 1. */
function pressed(u: number): number {
  if (u < 0.15) return u / 0.15;
  return u < 0.3 ? 1 : max(0, 1 - (u - 0.3) / 0.5);
}

function partsLine(live: LiveLayer, { bits, press }: Pictures, t: number, width: number, scroll: number): void {
  const { y, speed, every } = LINE;
  const slid = t * speed - scroll * LINE_PACE;
  const round = Math.ceil((width + every) / every / bits.length) * bits.length;
  for (let i = 0; i < round; i++) live.stamp(bits[i % bits.length]!, wrap(i * every + slid, -every, round * every - every), y - 20, 60, 50);
  live.g.rect(0, y, width, 24).fill(0x171b30);
  for (let x = wrap(slid, -30, 0); x < width; x += 30) live.g.rect(x, y + 3, 16, 6);
  live.g.fill(0x333b5c);
  live.g.rect(0, y + 22, width, 5).fill(0x4f5a80);
  for (let i = 0; i < (TILE * 2) / LINE.press; i++) littlePress(live, press, passing(i * LINE.press + 250, LINE_PACE, scroll), (t * 0.5 + i * 0.37) % 1);
}

function littlePress(live: LiveLayer, picture: Texture, x: number, u: number): void {
  const down = pressed(u) * LINE.drop;
  live.stamp(picture, x, 296 + down, 116, 182);
  live.g.rect(x - 58, 296, 116, 46).fill(0x313a5e);
  if (u < 0.13 || u > 0.3) return;
  const spent = (u - 0.13) / 0.17;
  live.glow(x, LINE.y - 2, 70, 0xffd278, 0.7 * (1 - spent));
  for (let i = 0; i < 8; i++) {
    const [out, up] = [cos(i) * 50 * spent, abs(sin(i * 3)) * 40 * spent];
    live.line([[x + out, LINE.y - 6 - up], [x + out * 1.24, LINE.y - 10 - up * 1.3]], 0xffeba0, 3, 1 - spent);
  }
}

export const robotFactory: LivingScene | null = (set) => {
  const art = pictures(set);
  set.layer(WALL_PACE, wall);
  const back = set.live();
  const middle = set.live();
  set.layer(LINE_PACE, floor, { top: 690 });
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    back.begin();
    furnaceGlows(back, t, scroll);
    turnGears(back, art, t, scroll);
    for (const x of onBothTiles(600)) ladle(back, t, passing(x, LADLE_PACE, scroll));
    partsLine(middle.begin(), art, t, width, scroll);

    front.begin();
    front.drift(t, { width, slide: scroll * 0.3 }, 24, 10, -40, 6, (x, y, near) => front.dot(x, y, 1 + near * 1.8, 0xffc45a, 0.8));
    front.vignette(width, 0x08081e, 0.4);
  };
};
