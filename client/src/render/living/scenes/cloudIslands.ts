/** Cloud Islands: a rainbow, hot-air balloons, small islands with windmills bobbing by, and cloud below. */
import type { Texture } from 'pixi.js';
import { TAU, rng, wrap } from '../noise.ts';
import { ARTBOARD_HEIGHT, cloud, fade, line, oval, paint, type Ctx } from '../paint.ts';
import type { LiveLayer } from '../live.ts';
import { passing, type LivingScene } from '../scene.ts';
import { cloudsAdrift } from './shared.ts';

const { sin, PI } = Math;
const RAINBOW = [0xff6e78, 0xffb45a, 0xfff078, 0x82e18c, 0x78b4ff, 0xbe8cff] as const;
/** Small islands: x, y, size, and whether a windmill stands on it. */
const ISLETS = [[250, 250, 0.75, false], [488, 300, 1, true], [1076, 300, 1.1, true], [1500, 235, 0.8, false], [2050, 330, 1.2, true], [2700, 270, 0.9, false]] as const;
const ISLET_PACE = 0.15;

function balloon(a: string, b: string): Texture {
  return paint(120, 170, (g) => {
    g.translate(60, 66);
    const bag = new Path2D('M-14 56C-74 6 -56 -62 0 -62C56 -62 74 6 14 56Z');
    g.fillStyle = a;
    g.fill(bag);
    g.save();
    g.clip(bag);
    for (const [x, wide] of [[-44, 15], [0, 17], [44, 15]] as const) oval(g, x, -4, wide, 66, b);
    oval(g, -26, -30, 13, 24, 'rgba(255,255,255,.35)', 0.4);
    g.restore();
    line(g, [[-13, 57], [-9, 78]], '#6b4a3a', 2);
    line(g, [[13, 57], [9, 78]], '#6b4a3a', 2);
    g.fillStyle = '#a8703c';
    g.fillRect(-11, 77, 22, 16);
  });
}

/** A little floating island, 140 by 130, its grass at y = 30. */
function islet(g: Ctx): void {
  const shape = new Path2D('M8 30H132Q116 66 84 74L70 118L52 72Q18 64 8 30Z');
  g.fillStyle = fade(g, 30, 118, '#c3a3d0', '#a07fb5', '#8a6aa5');
  g.fill(shape);
  g.save();
  g.clip(shape);
  line(g, [[0, 56], [60, 62], [140, 54]], 'rgba(255,255,255,.14)', 6);
  line(g, [[20, 76], [70, 82], [120, 74]], 'rgba(0,0,20,.10)', 8);
  for (const [down, colour] of [[14, '#5fb58a'], [10, '#8fd694'], [4, '#c9f5a8']] as const) {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(0, 28);
    g.lineTo(140, 28);
    for (let x = 140; x >= 0; x -= 7) g.lineTo(x, 30 + down + sin(x * 0.9 + down) * 2.4);
    g.fill();
  }
  g.restore();
  const r = rng(9);
  for (let x = 10; x < 131; x += 2.4) line(g, [[x, 32], [x + (r() - 0.5) * 4, 27 - r() * 6]], r() < 0.5 ? '#c9f5a8' : '#8fd694', 1.8);
}

function windmill(live: LiveLayer, x: number, y: number, size: number, turn: number): void {
  const { g } = live;
  const at = (dx: number, dy: number): [number, number] => [x + dx * size, y + dy * size];
  g.poly([...at(-9, 0), ...at(-4, -170), ...at(4, -170), ...at(9, 0)]).fill(0xe8ebf6);
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * TAU) / 3;
    const blade = (px: number, py: number) => at(px * Math.cos(a) - py * Math.sin(a), -170 + px * Math.sin(a) + py * Math.cos(a));
    g.poly([...blade(-4, 0), ...blade(-10, -34), ...blade(-2, -100), ...blade(4, -34), ...blade(4, 0)]).fill(0xffffff);
    g.poly([...blade(0, 0), ...blade(-2, -100), ...blade(4, -34), ...blade(4, 0)]).fill(0xc5cbe6);
  }
  const [hubX, hubY] = at(0, -170);
  g.circle(hubX, hubY, 9 * size).fill(0xffc928);
}

export const cloudIslands: LivingScene = (set) => {
  set.sky('#4f74ea', '#a9b8fa', '#ffd9ee');
  const white = [1, 2, 3, 4].map((i) => set.keep(cloud(i + 20, '#ffffff', '#f3e3fb', '#c9b3ec')));
  const pink = [6, 7].map((i) => set.keep(cloud(i, '#fff', '#ffe6f4', '#e0b9e6')));
  const balloons = [set.keep(balloon('#ff6b6b', '#ffd84d')), set.keep(balloon('#7a5af0', '#ffb3e0'))] as const;
  const island = set.keep(paint(140, 130, islet, { scale: 2 }));
  const sky = set.live();
  const rainbow = set.live();
  const far = set.live();
  const near = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const sunX = width * 0.82;
    sky.begin().glow(sunX, 420, 520, 0xfff6cd, 0.95);
    sky.beams(t, sunX, 420, 16, 820, 2 * PI, 0xfffadc, 0.28);
    sky.dot(sunX, 420, 60, 0xfffbe4);
    rainbow.begin();
    RAINBOW.forEach((color, i) => {
      rainbow.g.arc(width * 0.4, 760, 560 - i * 15, PI, 2 * PI).stroke({ color, width: 15, alpha: 0.3 + 0.07 * sin(t * 0.6) });
    });

    far.begin();
    cloudsAdrift(far, white, t, width, scroll * 0.03, [[90, 330, 1.1, 5, 0.7], [430, 160, 0.9, 4, 0.65], [760, 250, 1.3, 6, 0.75], [1150, 170, 1, 5, 0.6]]);
    const float = (x: number, pace: number) => wrap(x * (width / 1194) - scroll * pace, -120, width + 120);
    far.stamp(balloons[0], float(700 + sin(t * 0.2) * 40, 0.04), 190 + sin(t * 0.7) * 12, 90, 127);
    far.stamp(balloons[1], float(330 - sin(t * 0.17) * 40, 0.025), 230 + sin(t * 0.6 + 2) * 10, 60, 85);

    near.begin();
    ISLETS.forEach(([x, y, size, mill], i) => {
      const at = passing(x, ISLET_PACE, scroll);
      if (at > width + 150) return;
      const top = y + sin(t * 0.8 + i) * 7;
      if (mill) windmill(near, at + 24 * size, top + 2, 0.42 * size, t * 1.9 + i);
      near.stamp(island, at, top + 35 * size, 140 * size, 130 * size);
    });
    near.birds(((52 * t) % (width + 400)) - 200, 400, t, 5, 1, 0x5a62b8, 0.9);
    cloudsAdrift(near, white, t, width, scroll * 0.08, [[0, 600, 1.9, 15, 0.85], [520, 660, 2.2, 18, 0.9], [980, 610, 2, 13, 0.85]]);
    // A sea of cloud, a long way down.
    cloudsAdrift(near, pink, t, width, scroll * 0.12, [[100, ARTBOARD_HEIGHT - 34, 2.4, 30, 0.97], [560, ARTBOARD_HEIGHT - 4, 2.8, 38, 0.97], [1000, ARTBOARD_HEIGHT - 28, 2.5, 33, 0.97], [1400, ARTBOARD_HEIGHT - 10, 2.7, 35, 0.97]]);

    front.begin().drift(t, { width, slide: scroll * 0.3 }, 26, 90, -26, 3, (x, y, z, i) => front.oval(x, y, 6 * z, 3 * z, [0xffb3dc, 0xffffff, 0xffe08a][i % 3]!));
  };
};
