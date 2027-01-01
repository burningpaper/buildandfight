/** Funfair Frenzy: a fair at night, with a big wheel turning, a roller coaster going by, fireworks, and balloons let go. */
import { TAU, hash, rng, wrap } from '../../noise.ts';
import { TILE, dot, everywhere, fade, haze, line, poly, ridge, type Ctx } from '../../paint.ts';
import type { LiveLayer } from '../../live.ts';
import type { LivingScene } from '../../scene.ts';

const { sin, cos, floor, abs, atan2, PI } = Math;
const WHEEL_PACE = 0.14;
const COASTER_PACE = 0.24;
const TENT_PACE = 0.36;
/** The big wheel's hub, and its size. */
const WHEEL = { x: 420, y: 372, r: 168, cabins: 12 } as const;
const BULBS = [0xff5f7a, 0xffd84d, 0x5fd8ff, 0x8fe86a, 0xff9de8] as const;
const DARK_BULB = 0x4a3a7a;
const SPARKS = [0xff788c, 0xffe15a, 0x78d7ff, 0x96ff96] as const;
const CREAM = '#fff4e0';
/** Where each tent's left edge is, its foot, its width and height, and its colour. */
const TENTS = [[60, 560, 180, 92, '#e2372f'], [290, 578, 120, 64, '#ffb43d'], [760, 556, 210, 104, '#2f8ff0'], [1240, 566, 160, 84, '#8f4fd8']] as const;
const SKINS = [0xffd6b0, 0xc98d62] as const;
const TRAIN = { cars: 6, apart: 42, speed: 185 } as const;
const BURST_SECONDS = 2.9;

const bulb = (i: number): number => BULBS[((i % 5) + 5) % 5]!;
/** The height of the coaster's rail: it comes round again exactly once a tile. */
const rail = (x: number): number => 380 - sin((x / TILE) * TAU * 3) * 92 - sin((x / TILE) * TAU * 6 + 1) * 26;

function coaster(g: Ctx): void {
  for (let x = 0; x < TILE; x += 21) line(g, [[x, rail(x) + 6], [x, 660]], 'rgba(190,170,255,.30)', 3);
  for (let x = 0; x < TILE; x += 42) line(g, [[x, 620], [x + 42, 480]], 'rgba(190,170,255,.18)', 2.5);
  const along = Array.from({ length: TILE / 6 + 3 }, (_, i) => i * 6 - 6);
  line(g, along.map((x) => [x, rail(x) + 11] as const), '#a53f78', 6);
  line(g, along.map((x) => [x, rail(x)] as const), '#ff6fae', 7);
  for (let x = 0; x < TILE; x += 12) line(g, [[x, rail(x)], [x, rail(x) + 11]], '#ffb8d8', 2.5);
}

function tent(g: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  for (let i = 0; i < 8; i++) {
    const stripe = i % 2 ? colour : CREAM;
    poly(g, [[x + w / 2, y - h], [x + (w * i) / 8, y], [x + (w * (i + 1)) / 8, y]], stripe);
    g.fillStyle = stripe;
    g.fillRect(x + (w * i) / 8 + w * 0.03, y, (w / 8) * 0.94, h);
    dot(g, x + (w * (i + 0.5)) / 8, y, w / 16, stripe);
  }
  poly(g, [[x + w / 2, y - h], [x + w, y], [x + w * 0.6, y]], 'rgba(0,0,60,.16)');
  g.fillStyle = '#1b1440';
  g.beginPath();
  g.moveTo(x + w * 0.38, y + h);
  g.quadraticCurveTo(x + w / 2, y - 4, x + w * 0.62, y + h);
  g.fill();
  line(g, [[x + w / 2, y - h], [x + w / 2, y - h - 26]], '#ffffff', 3);
}

/** Dark hedges for the tents to stand in, so the picture has a floor whatever the ground does. */
function fairground(g: Ctx): void {
  for (const [x, y, w, h, colour] of TENTS) tent(g, x, y, w, h, colour);
  g.fillStyle = fade(g, 610, 834, '#2c2258', '#1b1440');
  g.fillRect(0, 640, TILE, 194);
  const r = rng(6);
  for (let x = 0; x < TILE; x += 26) dot(g, x, 642 + r() * 8, 18 + r() * 12, '#2c2258');
}

function bigWheel(live: LiveLayer, x: number, t: number): void {
  const { y, r, cabins } = WHEEL;
  for (const side of [-76, 76]) live.line([[x, y], [x + side, y + 250]], 0x8f7ad8, 11);
  for (const ring of [r, r - 18]) live.g.circle(x, y, ring).stroke({ color: 0xc3b0ff, width: 5 });
  for (let i = 0; i < cabins; i++) {
    const turn = t * 0.28 + (i / cabins) * TAU;
    const [cx, cy] = [x + cos(turn) * r, y + sin(turn) * r];
    live.line([[x, y], [cx, cy]], 0xc3b0ff, 3, 0.75);
    for (let j = 2; j < 8; j++) {
      const lit = (floor(t * 6) + j + i) % 3 === 0;
      live.dot(x + ((cx - x) * j) / 8, y + ((cy - y) * j) / 8, lit ? 4 : 2.6, lit ? 0xfff6c9 : bulb(i));
    }
    const sway = sin(t * 2 + i) * 2;
    live.g.moveTo(cx - 15 + sway, cy + 20).arc(cx + sway, cy + 24, 15, PI, 0, true).closePath().fill(bulb(i));
    live.g.poly([cx - 17 + sway, cy + 12, cx, cy + 2, cx + 17 + sway, cy + 12]).fill(0xffffff);
    live.dot(cx - 5 + sway, cy + 18, 3.6, SKINS[0]);
    live.dot(cx + 5 + sway, cy + 18, 3.6, SKINS[1]);
  }
  live.dot(x, y, 17, 0xffd84d);
}

/** A train on the rails, arms in the air. `at` is where the picture's left edge is on screen. */
function train(live: LiveLayer, t: number, scroll: number, width: number): void {
  const slid = scroll * COASTER_PACE;
  for (let i = 0; i < TRAIN.cars; i++) {
    const x = wrap(t * TRAIN.speed - i * TRAIN.apart - slid, -260, width + 260);
    const on = x + slid;
    const turn = atan2(rail(on + 6) - rail(on - 6), 12);
    const y = rail(on) - 11;
    /** A point of the car, leaning with the rail. */
    const at = (dx: number, dy: number) => [x + dx * cos(turn) - dy * sin(turn), y + dx * sin(turn) + dy * cos(turn)] as const;
    live.g.poly([at(-19, -8), at(-14, -11), at(16, -11), at(19, -6), at(19, 6), at(14, 10), at(-15, 10), at(-19, 6)].flat()).fill(i ? bulb(i) : 0xffd84d);
    SKINS.forEach((skin, j) => {
      const dx = -6 + j * 14;
      live.dot(...at(dx, -16), 6, skin);
      live.line([at(dx - 2, -20), at(dx - 7, -31)], skin, 3);
    });
  }
}

/** A rocket bursting into thirty sparks, somewhere new each time. */
function firework(live: LiveLayer, t: number, which: number, width: number): void {
  const turn = t / BURST_SECONDS + which * 0.41;
  const n = floor(turn);
  const age = turn - n;
  const x = (0.1 + 0.8 * hash(n * 3 + which)) * width;
  const y = 130 + hash(n * 7 + which) * 130;
  const colour = SPARKS[floor(hash(n + which * 9) * 4)]!;
  const r = 96 * (1 - (1 - age) ** 3);
  live.glow(x, y, r * 1.4, colour, 0.3 * (1 - age));
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * TAU;
    const out = r * (k % 2 ? 1 : 0.6);
    const [px, py] = [x + cos(a) * out, y + sin(a) * out + age * age * 40];
    live.line([[px, py], [px - cos(a) * 12 * (1 - age), py - sin(a) * 12 * (1 - age)]], colour, 3, 1 - age);
  }
}

/** Strings of coloured lights from pole to pole, blinking in turn. */
function fairyLights(live: LiveLayer, t: number, scroll: number, width: number): void {
  const long = 420;
  const first = floor((scroll * TENT_PACE) / long);
  for (let k = first; (k - first) * long < width + long; k++) {
    const left = k * long - scroll * TENT_PACE;
    const points = Array.from({ length: 27 }, (_, j) => [left + (j / 26) * long, 200 + sin((j / 26) * PI) * 62 + sin(t + j) * 1.5] as const);
    live.line(points, 0x2a1f5a, 3);
    points.forEach(([x, y], j) => {
      if (j % 2) return;
      const lit = (floor(t * 4) + j / 2) % 3 !== 0;
      if (lit) live.glow(x, y + 7, 20, 0xffebaa, 0.6);
      live.dot(x, y + 7, 6, lit ? bulb(j / 2 + abs(k)) : DARK_BULB);
    });
  }
}

function balloons(live: LiveLayer, t: number, scroll: number, width: number): void {
  for (let i = 0; i < 7; i++) {
    const up = (t * 0.05 + hash(i)) % 1;
    const x = wrap(hash(i + 4) * (width + 80) + sin(t * 0.8 + i) * 22 - scroll * TENT_PACE, -40, width + 40);
    const y = 700 - up * 820;
    live.line([[x, y + 17], [x + sin(t * 2 + i) * 5, y + 54]], 0xffffff, 1.5, 0.55);
    live.oval(x, y, 15, 19, bulb(i));
    live.oval(x - 5, y - 7, 4, 6, 0xffffff, 0.6);
  }
}

export const funfairFrenzy: LivingScene | null = (set) => {
  set.sky('#15103f', '#4a2a8a', '#e0608f');
  const sky = set.live();
  set.layer(0.05, (g) => {
    ridge(g, { y: 560, h: 110, w: 260, seed: 5, top: '#3a2c7a', bottom: '#5a3c8c', patches: 40 });
    haze(g, 540, 110, '255,140,190', 0.3);
  }, { top: 400 });
  const wheel = set.live();
  set.layer(COASTER_PACE, (g) => everywhere(g, () => coaster(g)), { top: 220 });
  const riders = set.live();
  set.layer(TENT_PACE, (g) => everywhere(g, () => fairground(g)), { top: 420 });
  const near = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    sky.begin();
    sky.drift(0, { width, slide: 0 }, 70, 0, 0, 3, (x, y, z) => sky.dot(x, y * 0.45, z * 1.5, 0xffffff, 0.3 + 0.5 * abs(sin(t + x))));
    for (let i = 0; i < 3; i++) firework(sky, t, i, width);
    wheel.begin();
    const first = wrap(WHEEL.x - scroll * WHEEL_PACE, -300, TILE - 300);
    for (const x of [first, first + TILE]) if (x < width + 300) bigWheel(wheel, x, t);
    train(riders.begin(), t, scroll, width);
    near.begin();
    fairyLights(near, t, scroll, width);
    balloons(near, t, scroll, width);
    front.begin();
    front.drift(t, { width, slide: scroll * 0.3 }, 44, 8, 34, 6, (x, y, z, i) => {
      const [long, flat, turn] = [5 * z, 3 * z * cos(t * 4 + i), t * 2 + i];
      const corner = (a: number, b: number) => [x + a * cos(turn) - b * sin(turn), y + a * sin(turn) + b * cos(turn)];
      front.g.poly([...corner(-long, -flat), ...corner(long, -flat), ...corner(long, flat), ...corner(-long, flat)]).fill(bulb(i));
    });
    front.vignette(width, 0x140532, 0.45);
  };
};
