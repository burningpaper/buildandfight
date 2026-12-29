/** Whispering Woods: trunks three deep under a roof of leaves, sunbeams, birds, falling leaves and fireflies. */
import { hash, rng, rolling } from '../noise.ts';
import { ARTBOARD_HEIGHT, TILE, dot, everywhere, fade, haze, line, oval, paint, type Ctx } from '../paint.ts';
import type { LiveLayer } from '../live.ts';
import type { LivingScene } from '../scene.ts';

const { sin, cos, abs, max, floor } = Math;
const PACE = { far: 0.1, middle: 0.26, near: 0.55 } as const;
const LEAVES = [0xe8b63a, 0x8fd05a, 0xd9793a, 0xbfe07a] as const;
/** The big dark trunks: where, and how wide. */
const NEAR_TRUNKS = [[96, 74], [597, 76], [1048, 74], [1440, 70]] as const;
const FERN = { width: 270, height: 250 } as const;

/** Bark, lit from the left. */
function bark(g: Ctx, x: number, width: number, ...stops: [number, string][]): void {
  const across = g.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
  for (const [at, colour] of stops) across.addColorStop(at, colour);
  g.fillStyle = across;
}

/** A row of trunks that spread out at the foot. */
function trunks(g: Ctx, look: { count: number; width: number; dark: string; lit: string; foot: number; seed: number }): void {
  const { count, dark, lit, foot } = look;
  everywhere(g, () => {
    const r = rng(look.seed);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.2 + r() * 0.6) / count) * TILE;
      const q = look.width * (0.7 + r() * 0.6);
      bark(g, x, q, [0, dark], [0.35, lit], [1, dark]);
      g.beginPath();
      g.moveTo(x - q * 0.5, 0);
      g.lineTo(x - q * 0.52, foot - 60);
      g.quadraticCurveTo(x - q * 0.6, foot - 10, x - q * 1.05, foot);
      g.lineTo(x + q * 1.05, foot);
      g.quadraticCurveTo(x + q * 0.6, foot - 10, x + q * 0.52, foot - 60);
      g.lineTo(x + q * 0.5, 0);
      g.fill();
      for (let j = 0; j < 14; j++) {
        const y = r() * foot;
        const at = x + (r() - 0.5) * q * 0.7;
        line(g, [[at, y], [at + 2, y + 20 + r() * 50]], 'rgba(0,20,10,.16)', 2 + r() * 2);
      }
    }
  });
}

/** Leaves along the top of the screen, down to about `y`. */
function canopy(g: Ctx, y: number, [dark, middle, lit]: readonly [string, string, string], seed: number): void {
  everywhere(g, () => {
    const r = rng(seed);
    for (let i = 0; i < 100; i++) {
      const x = r() * TILE;
      const down = r() * r() * y - 30;
      const q = 26 + r() * 34;
      dot(g, x + 3, down + 9, q, dark);
      dot(g, x, down, q * 0.92, middle);
      if (r() < 0.6) dot(g, x - 6, down - 6, q * 0.5, lit);
    }
    for (let i = 0; i < 200; i++) oval(g, r() * TILE, r() * (y + 26), 9, 4, r() < 0.5 ? middle : lit, r() * 3);
  });
}

/** The forest floor: a mossy bank the trunks stand in. It shows where a river has cut the ground away. */
function mossyFloor(g: Ctx, y: number, top: string, bottom: string, seed: number): void {
  g.fillStyle = fade(g, y - 20, ARTBOARD_HEIGHT, top, bottom);
  g.beginPath();
  g.moveTo(0, ARTBOARD_HEIGHT);
  for (let x = 0; x <= TILE; x += 6) g.lineTo(x, y - rolling(x, 90, seed, TILE) * 26);
  g.lineTo(TILE, ARTBOARD_HEIGHT);
  g.fill();
  everywhere(g, () => {
    const r = rng(seed);
    for (let i = 0; i < 70; i++) oval(g, r() * TILE, y + 12 + r() * 90, 16 + r() * 26, 5 + r() * 5, r() < 0.5 ? 'rgba(200,255,170,.13)' : 'rgba(10,60,40,.13)');
  });
}

function ferns(g: Ctx): void {
  g.strokeStyle = '#4f9a63';
  g.lineWidth = 4;
  everywhere(g, () => {
    for (let x = 0; x < TILE; x += 42) {
      for (let a = -3; a <= 3; a++) {
        g.beginPath();
        const y = 664 - rolling(x, 90, 12, TILE) * 26 + hash(x) * 10;
        const size = 0.7 + hash(x + 5) * 0.7;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + a * 9 * size, y - 54 * size, x + a * 20 * size, y - (36 - abs(a) * 6) * size);
        g.stroke();
      }
    }
  });
}

function nearTrunks(g: Ctx): void {
  everywhere(g, () => {
    for (const [x, width] of NEAR_TRUNKS) {
      bark(g, x, width, [0, '#2f3b2c'], [0.3, '#6b5a3c'], [1, '#2a2f26']);
      g.fillRect(x - width / 2, 0, width, ARTBOARD_HEIGHT);
      const r = rng(x);
      for (let j = 0; j < 46; j++) {
        const y = r() * ARTBOARD_HEIGHT;
        const at = x + (r() - 0.5) * width * 0.8;
        line(g, [[at, y], [at + (r() - 0.5) * 6, y + 26 + r() * 50]], r() < 0.5 ? 'rgba(0,0,0,.24)' : 'rgba(255,230,170,.10)', 2 + r() * 3);
      }
      for (let j = 0; j < 22; j++) oval(g, x - width * 0.4 + r() * width * 0.3, 300 + r() * 380, 9, 5, r() < 0.5 ? '#5fae52' : '#3f8a47');
    }
  });
}

/** Dark fern fronds fanning out of the bottom left corner. */
function fernCorner(g: Ctx): void {
  for (let i = 0; i < 6; i++) {
    const a = -0.25 - i * 0.22;
    const long = 210 - i * 12;
    for (let j = 1; j < 15; j++) {
      const u = j / 15;
      const x = 10 + cos(a) * long * u;
      const y = FERN.height + 10 + sin(a) * long * u + u * u * 60;
      const half = 17 * (1 - u * 0.7);
      oval(g, x, y - 10 * (1 - u), half, 4.5, '#123d2a', a - 1.1);
      oval(g, x, y + 10 * (1 - u), half, 4.5, '#123d2a', a + 1.1);
    }
  }
}

/** A leaf turning over as it falls. */
function leaf(live: LiveLayer, x: number, y: number, near: number, colour: number, time: number, i: number): void {
  const turn = sin(time * 1.4 + i) * 1.3 + i;
  const flat = 0.35 + 0.65 * abs(cos(time * 2 + i));
  const at = (along: number, across: number): [number, number] => [x + (cos(turn) * along - sin(turn) * across * flat) * near, y + (sin(turn) * along + cos(turn) * across * flat) * near];
  live.g.poly([at(-10, 0), at(-5, -4.6), at(2, -5), at(10, 0), at(2, 5), at(-5, 4.6)].flat()).fill(colour);
  live.line([at(-10, 0), at(10, 0)], 0x463214, 1.3, 0.5);
}

export const whisperingWoods: LivingScene = (set) => {
  set.sky('#f3ffd0', '#c9efb0', '#8fcf9b');
  const sun = set.live();
  set.layer(PACE.far, (g) => {
    trunks(g, { count: 21, width: 26, dark: '#9fcf9c', lit: '#b9dfad', foot: 640, seed: 3 });
    mossyFloor(g, 640, '#a6d6a0', '#7dbb82', 3);
    canopy(g, 170, ['#7dbb82', '#8fcb8c', '#b9e3a0'], 4);
    haze(g, 520, 240, '235,255,205', 0.75);
  });
  const beams = set.live();
  set.layer(PACE.middle, (g) => {
    trunks(g, { count: 11, width: 48, dark: '#4d8463', lit: '#6fa877', foot: 680, seed: 12 });
    canopy(g, 120, ['#3c8259', '#55a266', '#8fd07a'], 14);
    mossyFloor(g, 668, '#5fa873', '#2f7a58', 12);
    ferns(g);
    haze(g, 610, 110, '225,255,200', 0.5);
  });
  set.layer(PACE.near, (g) => {
    nearTrunks(g);
    canopy(g, 74, ['#174f33', '#24734a', '#4fae58'], 31);
  });
  const nearBeams = set.live();
  const fern = set.keep(paint(FERN.width, FERN.height, fernCorner));
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const sunX = width * 0.28;
    sun.begin().glow(sunX, -20, 620, 0xffffd7, 0.9);
    beams.begin().beams(t, sunX, -120, 9, 980, 1.25, 0xffffcd, 0.5);
    beams.birds(((46 * t) % (width + 400)) - 200, 250, t, 3, 1, 0x3b6b4d, 0.8);
    nearBeams.begin().beams(t + 9, sunX + 90, -80, 4, 900, 0.7, 0xffffd7, 0.28);

    front.begin();
    const view = { width, slide: scroll * 0.25 };
    front.drift(t, view, 30, -20, 42, 2, (x, y, near, i) => leaf(front, x, y, near, LEAVES[floor(i % 4)]!, t, i));
    front.drift(t, view, 18, 7, -6, 6, (x, y, near, i) => {
      const lit = max(0, sin(t * 1.6 + i * 1.7 + hash(i)));
      front.glow(x, 430 + y * 0.45, 20 * near, 0xf0ff82, 0.8 * lit);
      front.dot(x, 430 + y * 0.45, 2.6, 0xffffcd, lit);
    });
    for (const side of [-1, 1] as const) {
      const corner = front.stamp(fern, side < 0 ? -20 : width + 20, ARTBOARD_HEIGHT + 20, FERN.width, FERN.height, 1, 0xffffff, side * sin(t * 0.9) * 0.025);
      corner.anchor.set(0, 1);
      if (side > 0) corner.scale.x *= -1;
    }
    front.vignette(width, 0x0a321e, 0.35);
  };
};
