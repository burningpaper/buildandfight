/** Frozen Peak: the northern lights over two ranges of snowy mountains, pines, and snow blowing off the tops. */
import { rng } from '../noise.ts';
import { TILE, cloud, everywhere, haze, pine, ridge, skyline } from '../paint.ts';
import { passing, type LivingScene } from '../scene.ts';
import { cloudsAdrift } from './shared.ts';

const { sin, abs } = Math;
const MID = { y: 590, h: 250, w: 230, seed: 13, sharp: true } as const;
const MID_PACE = 0.14;
const LIGHTS = [0x6effc8, 0x78dcff, 0xbe96ff] as const;
const STRIP = 14;

/** Where the snow blows from: the tops of the nearer range. */
function peaksOf(f: (x: number) => number): number[] {
  const peaks: number[] = [];
  for (let x = 0; x < TILE; x += 8) {
    if ([-120, -60, -24, 24, 60, 120].every((dx) => f(x + dx) > f(x))) peaks.push(x);
  }
  return peaks.slice(0, 8);
}

export const frozenPeak: LivingScene = (set) => {
  set.sky('#23508f', '#7fb8ea', '#e8f7ff');
  const clouds = [set.keep(cloud(3, '#fff', '#e3eefc', '#bcd3f0'))];
  const lights = set.live();
  set.layer(0.05, (g) => {
    ridge(g, { y: 470, h: 330, w: 190, seed: 4, top: '#7d9fd3', bottom: '#c3dcf3', sharp: true, snow: 'rgba(255,255,255,.92)', snowLine: 262 });
    haze(g, 480, 120, '225,240,255', 0.8);
  });
  const between = set.live();
  set.layer(MID_PACE, (g) => {
    ridge(g, { ...MID, top: '#5b86c4', bottom: '#a5cbec', snow: '#ffffff', snowLine: 418, rim: 'rgba(255,255,255,.9)' });
    everywhere(g, () => {
      const r = rng(5);
      for (let i = 0; i < 64; i++) pine(g, r() * TILE, 560 + r() * 70, 34 + r() * 34, '#4d8a97', '#336c80', 'rgba(255,255,255,.85)');
    });
    haze(g, 610, 80, '225,242,255', 0.7);
  });
  const blown = set.live();
  const front = set.live(set.front);
  const mid = skyline(MID);
  const peaks = peaksOf(mid);

  return ({ time: t, width, scroll }) => {
    lights.begin();
    LIGHTS.forEach((colour, k) => {
      for (let x = -20; x < width + 20; x += STRIP) {
        const y = 110 + k * 46 + sin(x / 130 + t * 0.5 + k * 2) * 34 + sin(x / 47 - t * 0.7) * 12;
        lights.curtain(x, y, STRIP + 0.5, 96 + 44 * sin(x / 90 + t * 0.8 + k), colour, 0.2 + 0.13 * sin(x / 60 + t * 1.2 + k * 3));
      }
    });
    lights.drift(t, { width, slide: 0 }, 40, 0, 0, 8, (x, y, near) => lights.dot(x, y * 0.25, near * 1.7, 0xffffff, 0.3 + 0.5 * abs(sin(t * 1.4 + x))));
    between.begin();
    cloudsAdrift(between, clouds, t, width, scroll * 0.06, [[200, 430, 1.4, 8, 0.75], [820, 450, 1.8, 12, 0.7]]);
    blown.begin();
    peaks.forEach((x, i) => {
      for (const at of [x, x + TILE]) {
        const place = passing(at, MID_PACE, scroll);
        if (place < width + 100) blown.smoke(t + i, place, mid(x) + 6, 9, 90, -8, 0xffffff, 0.34, 6, 30);
      }
    });
    front.begin();
    const view = { width, slide: scroll * 0.3 };
    front.drift(t, view, 80, -26, 62, 2, (x, y, near) => front.dot(x, y, 1 + near * 3, 0xffffff, 0.35 + near * 0.55));
    front.drift(t, view, 16, -70, 130, 9, (x, y, near) => front.dot(x, y, 5 + near * 8, 0xffffff, 0.36));
    front.vignette(width, 0x14326e, 0.3);
  };
};
