/** Deep Sea: light coming down through blue water, a whale going by a long way off, shoals of fish, and bubbles. */
import type { Texture } from 'pixi.js';
import { hash, rng } from '../noise.ts';
import { TILE, everywhere, fade, haze, line, oval, paint, ridge, type Ctx } from '../paint.ts';
import type { LiveLayer } from '../live.ts';
import { passing, type LivingScene } from '../scene.ts';

const { sin, PI } = Math;

/** Shoals: x, y, how many fish, pace, size, speed (px/s), and colours. The near ones are the bright ones. */
const SHOALS = [
  { x: 300, y: 250, count: 11, pace: 0.06, size: 0.6, speed: 14, body: 0x7fd3e6, fin: 0x4fa9c8 },
  { x: 1500, y: 390, count: 9, pace: 0.08, size: 0.7, speed: -11, body: 0x7fd3e6, fin: 0x4fa9c8 },
  { x: 900, y: 470, count: 6, pace: 0.16, size: 1, speed: 20, body: 0xffb02e, fin: 0xf07818 },
  { x: 2300, y: 330, count: 7, pace: 0.16, size: 1, speed: -18, body: 0xffd84d, fin: 0xf59b24 },
] as const;

function whale(g: Ctx): void {
  g.fillStyle = '#0e4a7c';
  g.fill(new Path2D('M20 96C60 40 190 20 300 52C340 64 372 74 404 66L446 30C452 52 446 68 432 78C450 84 462 98 464 116L410 96C380 116 330 132 270 138L232 176L222 142C130 148 50 136 20 96Z'));
  oval(g, 74, 88, 5, 5, '#5fb0d8');
}

/** Tall weed a long way off, all one colour. */
function farWeed(g: Ctx, ground: (x: number) => number, colour: string, seed: number, count: number, height: number): void {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = r() * TILE;
    const y = ground(x) + 10;
    const h = height * (0.5 + r() * 0.7);
    const points = Array.from({ length: 9 }, (_, k): [number, number] => [x + sin(k * 1.3 + i) * 9, y - (h * k) / 8]);
    line(g, points, colour, 8 + r() * 5);
  }
}

function shoal(live: LiveLayer, t: number, x: number, y: number, { count, size, speed, body, fin }: (typeof SHOALS)[number]): void {
  const facing = speed > 0 ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const fx = x + (hash(i * 2.3) - 0.5) * 230 * size + sin(t * 0.7 + i) * 9;
    const fy = y + (hash(i * 5.9) - 0.5) * 120 * size + sin(t * 0.9 + i * 2) * 6;
    const wag = sin(t * 9 + i) * 3 * size;
    live.g.poly([fx - facing * 10 * size, fy, fx - facing * 24 * size, fy - 9 * size + wag, fx - facing * 24 * size, fy + 9 * size + wag]).fill(fin);
    live.oval(fx, fy, 14 * size, 8 * size, body);
    live.dot(fx + facing * 7 * size, fy - 2 * size, 1.9 * size, 0x0d2f55);
  }
}

export const deepSea: LivingScene = (set) => {
  set.sky('#5fdcec', '#1f8fc0', '#0d3f75');
  const whaleShape: Texture = set.keep(paint(480, 190, whale));
  const light = set.live();
  const far = set.live();
  set.layer(0.05, (g) => {
    const ground = ridge(g, { y: 610, h: 230, w: 200, seed: 7, top: '#2a86ae', bottom: '#1c5f8c' });
    everywhere(g, () => farWeed(g, ground, '#23769d', 5, 16, 90));
    haze(g, 600, 120, '60,160,190', 0.5);
  });
  const fish = set.live();
  set.layer(0.16, (g) => {
    const ground = ridge(g, { y: 690, h: 150, w: 150, seed: 15, top: '#1b6d8f', bottom: '#124a70', rim: 'rgba(150,240,240,.35)' });
    everywhere(g, () => farWeed(g, ground, '#14607a', 11, 15, 150));
    g.fillStyle = fade(g, 560, 834, 'rgba(13,63,117,0)', 'rgba(13,63,117,.6)');
    g.fillRect(0, 560, TILE, 274);
  });
  const nearFish = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    light.begin().beams(t, width * 0.47, -260, 13, 1180, 1.7, 0xe1ffff, 0.5);
    // The top of the water, bright and rippling.
    for (let i = 0; i < 9; i++) light.oval(((i + 0.5) / 9) * width + sin(t * 0.5 + i) * 24, 4 + sin(t * 0.8 + i * 2) * 4, width / 13, 5, 0xffffff, 0.28);
    far.begin().stamp(whaleShape, passing(1300 - t * 9, 0.02, scroll), 330 + sin(t * 0.4) * 12, 480, 190, 0.34);
    fish.begin();
    nearFish.begin();
    for (const group of SHOALS) {
      const at = passing(group.x + t * group.speed, group.pace, scroll);
      if (at < width + 200) shoal(group.size < 1 ? fish : nearFish, t, at, group.y, group);
    }
    front.begin().drift(t, { width, slide: scroll * 0.3 }, 30, 4, -34, 8, (x, y, near) => {
      const r = 3 + 7 * near * near;
      front.dot(x, y, r, 0xdff8ff, 0.2);
      front.g.circle(x, y, r).stroke({ color: 0xffffff, width: 1.4, alpha: 0.4 });
      front.g.moveTo(x - r * 0.6, y).arc(x, y, r * 0.6, PI, PI * 1.5).stroke({ color: 0xffffff, width: 1.6, alpha: 0.7 });
    });
    front.vignette(width, 0x00143c, 0.5);
  };
};
