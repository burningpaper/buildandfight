/** Lost Temple: a stepped pyramid with waterfalls and stone faces, parrots, sunbeams, and the jungle close around it. */
import { hash, rng, wrap } from '../../noise.ts';
import { TILE, everywhere, fade, haze, line, oval, poly, ridge, type Ctx } from '../../paint.ts';
import type { LiveLayer } from '../../live.ts';
import type { LivingScene } from '../../scene.ts';

const { sin, min, PI } = Math;
const TEMPLE_PACE = 0.14;
const NEAR_PACE = 0.3;
/** The middle of the pyramid. */
const TEMPLE_X = 640;
const STEPS = 9;
const STEP_PX = 40;
/** The stone faces either side, by their middles. */
const FACES = [420, 860] as const;
const WATERFALLS = [470, 806] as const;
/** Far enough in from the edge of the repeating picture that no leaf is cut off by it. */
const TRUNKS = [200, 1040] as const;
const GLOW_GREEN = 0x78ffbe;
const EYE_GREEN = 0xd2ffe6;
const LEAF_GREENS = ['#1f6b3a', '#2f8a42', '#58b04a'] as const;
const LEAF_VEIN = 'rgba(10,50,20,.5)';
/** Body and wing of each parrot. */
const PARROTS = [[0xe2372f, 0xffd84d], [0x2f8ff0, 0xffd84d], [0x35b85a, 0xe2372f]] as const;

/** One block of old stone: lit along the top, shaded below and at the side, and sometimes mossy. */
function block(g: Ctx, x: number, y: number, w: number, h: number, [top, bottom]: readonly [string, string], r: () => number): void {
  g.fillStyle = fade(g, y, y + h, top, bottom);
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,220,.22)';
  g.fillRect(x, y, w, 3);
  g.fillStyle = 'rgba(0,20,10,.28)';
  g.fillRect(x, y + h - 3, w, 3);
  g.fillRect(x + w - 3, y, 3, h);
  if (r() < 0.35) oval(g, x + r() * w, y + h * 0.2, 13, 6, 'rgba(90,150,60,.6)');
}

function pyramid(g: Ctx): void {
  const r = rng(3);
  for (let i = 0; i < STEPS; i++) {
    const [y, w] = [250 + i * STEP_PX, 110 + i * 58];
    const end = TEMPLE_X + w / 2;
    for (let x = TEMPLE_X - w / 2; x < end - 6; x += 46) block(g, x, y, min(46, end - x), STEP_PX, ['#b7b28a', '#857f5f'], r);
  }
  for (let i = 0; i < STEPS * 2; i++) {
    g.fillStyle = i % 2 ? '#a19b75' : '#cdc89f';
    g.fillRect(606, 250 + i * 20, 68, 20);
  }
  block(g, 590, 180, 100, 72, ['#a39d78', '#6f6a50'], r);
  poly(g, [[576, 182], [640, 140], [704, 182]], '#8f8a68');
  g.fillStyle = '#10190f';
  g.fillRect(620, 200, 40, 52);
  for (const x of FACES) stoneFace(g, x, r);
}

function stoneFace(g: Ctx, x: number, r: () => number): void {
  const y = 470;
  block(g, x - 48, y, 96, 140, ['#9f9a76', '#6b674e'], r);
  g.fillStyle = '#4c4a38';
  for (const [dx, dy, w, h] of [[-34, 36, 24, 15], [10, 36, 24, 15], [-8, 50, 16, 34], [-28, 96, 56, 14]] as const) g.fillRect(x + dx, y + dy, w, h);
  g.fillStyle = '#d8d3ab';
  for (let i = 0; i < 4; i++) g.fillRect(x - 25 + i * 14, y + 97, 8, 12);
}

function leaf(g: Ctx, x: number, y: number, turn: number, long: number, colour: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(long * 0.5, -long * 0.26, long, 0);
  g.quadraticCurveTo(long * 0.5, long * 0.26, 0, 0);
  g.fill();
  line(g, [[0, 0], [long * 0.92, 0]], LEAF_VEIN, 2.5);
  for (let i = 1; i < 6; i++) for (const side of [-0.1, 0.1]) line(g, [[(long * i) / 7, 0], [(long * i) / 7 + 12, long * side]], LEAF_VEIN, 1.5);
  g.restore();
}

/** A trunk with leaves down both sides of it, and a roof of leaves from tree to tree. */
function jungle(g: Ctx): void {
  const r = rng(9);
  for (const x of TRUNKS) {
    const bark = g.createLinearGradient(x - 46, 0, x + 46, 0);
    ['#33402a', '#6b6a45', '#2b3324'].forEach((colour, i) => bark.addColorStop(i / 2, colour));
    g.fillStyle = bark;
    g.fillRect(x - 46, 0, 92, 834);
    for (let i = 0; i < 30; i++) {
      const side = i % 2 ? 1 : -1;
      const turn = -0.9 + r() * 1.8;
      leaf(g, x + side * (26 + r() * 24), r() * 640, side > 0 ? turn : PI - turn, 55 + r() * 60, ['#2f7d3e', '#46a04a', '#1f5e36'][i % 3]!);
    }
  }
  for (let i = 0; i < TILE / 32; i++) leaf(g, i * 32, -34 + r() * 26, 0.5 + r() * 2.1, 70 + r() * 60, LEAF_GREENS[i % 3]!);
}

/** Every place on screen that a point at `x` on a repeating layer shows up. */
function showings(x: number, pace: number, scroll: number, width: number): number[] {
  const first = wrap(x - scroll * pace, -300, TILE - 300);
  return [first, first + TILE].filter((at) => at < width + 300);
}

function templeLife(live: LiveLayer, t: number, at: number): void {
  const pulse = 0.5 + 0.5 * sin(t * 1.5);
  const on = (x: number) => at + x - TEMPLE_X;
  live.glow(on(TEMPLE_X), 226, 76, GLOW_GREEN, 0.7 * pulse);
  for (const x of FACES) for (const eye of [-17, 23]) {
    live.glow(on(x + eye), 513, 26, GLOW_GREEN, pulse);
    live.dot(on(x + eye), 513, 4.5, EYE_GREEN, pulse);
  }
  WATERFALLS.forEach((x, which) => {
    for (let i = 0; i < 20; i++) {
      const fallen = (t * 0.8 + hash(i + (which + 1) * 9)) % 1;
      const px = on(x) + hash(i) * 30;
      live.line([[px, 372 + fallen * 215], [px, 406 + fallen * 215]], 0xe6ffff, 4, 0.7);
    }
    live.glow(on(x + 15), 604, 60, 0xf0ffff, 0.8);
  });
}

function parrots(live: LiveLayer, t: number, width: number): void {
  PARROTS.forEach(([body, wing], i) => {
    const x = wrap(300 + i * 130 + t * 72, -80, width + 80);
    const y = 190 + i * 46 + sin(t * 1.4 + i) * 26;
    const flap = sin(t * 9 + i) * 18;
    const shape = (points: readonly (readonly [number, number])[], colour: number) => live.g.poly(points.flatMap(([dx, dy]) => [x + dx, y + dy])).fill(colour);
    shape([[-46, 8], [-14, -4], [-12, 6]], wing);
    live.oval(x, y, 20, 9, body);
    live.dot(x + 19, y - 5, 8, body);
    shape([[25, -8], [34, -2], [24, 0]], 0x3a3226);
    live.dot(x + 20, y - 7, 2, 0xffffff);
    shape([[8, -3], [-12, -3], [-20, -12 - flap]], wing);
  });
}

/** Vines hanging from the roof of leaves, swaying. */
function vines(live: LiveLayer, t: number, scroll: number, width: number): void {
  for (let i = 0; i < 7; i++) for (const x of showings(150 + i * 236, NEAR_PACE, scroll, width)) {
    const long = 110 + hash(i) * 150;
    const sway = sin(t * 0.9 + i * 1.3) * 26;
    live.g.moveTo(x, -10).quadraticCurveTo(x + sway * 0.2, long * 0.5, x + sway, long).stroke({ color: 0x2f7a38, width: 6, cap: 'round' });
    for (let j = 1; j < 8; j++) {
      const u = j / 8;
      live.oval(x + sway * u * u + (j % 2 ? 9 : -9), long * u, 11, 5.5, j % 2 ? 0x58b04a : 0x3f9444);
    }
  }
}

export const lostTemple: LivingScene = (set) => {
  set.sky('#8fe0e6', '#d8f6cf', '#fff6c8');
  const sun = set.live();
  set.layer(0.05, (g) => {
    ridge(g, { y: 500, h: 210, w: 190, seed: 4, sharp: true, top: '#7fb79a', bottom: '#b9dcb0' });
    haze(g, 500, 130, '230,250,210', 0.8);
  }, { top: 250 });
  const birds = set.live();
  set.layer(TEMPLE_PACE, (g) => {
    everywhere(g, () => pyramid(g));
    // The jungle the temple stands in, and another hill of it between one temple and the next.
    ridge(g, { y: 640, h: 90, w: 210, seed: 12, top: '#6fb06a', bottom: '#3f8350', rim: 'rgba(225,255,190,.5)', patches: 150 });
  }, { top: 130 });
  const temple = set.live();
  const beams = set.live();
  set.layer(NEAR_PACE, jungle);
  const near = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const sunX = width * 0.7;
    sun.begin().glow(sunX, 110, 420, 0xfffcd2, 0.95);
    birds.begin().birds(wrap(200 + 30 * t, -200, width + 200), 190, t, 5, 1, 0x3f6b55, 0.8);
    temple.begin();
    for (const x of showings(TEMPLE_X, TEMPLE_PACE, scroll, width)) templeLife(temple, t, x);
    beams.begin().beams(t, sunX, -60, 8, 980, 1.3, 0xffffd7, 0.42);
    near.begin();
    vines(near, t, scroll, width);
    parrots(near, t, width);
    front.begin();
    front.drift(t, { width, slide: scroll * 0.3 }, 34, 8, -5, 5, (x, y, z) => front.dot(x, y, 1 + z * 2, 0xffffbe, 0.35 + 0.35 * sin(t * 1.7 + x)));
    front.vignette(width, 0x0a321e, 0.4);
  };
};
