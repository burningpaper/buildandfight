/**
 * Crystal Caverns: a deep blue cave with teeth of rock above and below,
 * beams of light coming down through a crack in the roof, bunches of
 * crystals that glow and twinkle, threads of light hanging from the roof,
 * and glittering dust in front. From the design's LevelCrystal.
 */
import { GEMS, LEANS, facets, gemColour, gemHeight } from '../../../gems.ts';
import type { LiveLayer } from '../../live.ts';
import { hash, rng, rolling } from '../../noise.ts';
import { TILE, everywhere, fade, poly, ridge, skyline, type Ctx } from '../../paint.ts';
import { passing, type LivingScene } from '../../scene.ts';

const { sin, max, PI } = Math;
/** How fast the cave's far and near sides slide, against the ground's 1. */
const PACE = { far: 0.08, near: 0.22 } as const;
/** The near side of the cave's floor. */
const FLOOR = { y: 640, h: 120, w: 100, seed: 14, sharp: true } as const;
const floorAt = skyline(FLOOR);
/** Where the crystals grow: x, y, size, colour, and up from the floor or down from the roof. */
const BUNCHES = [
  ...([[210, 1, 0], [560, 0.8, 1], [820, 1.15, 2], [1100, 0.9, 3], [1430, 1.05, 1]] as const).map(([x, scale, colour]) => [x, floorAt(x) + 22, scale, colour, 1] as const),
  [420, 70, 0.9, 2, -1], [940, 74, 1, 0, -1], [1540, 72, 0.9, 3, -1],
] as const;
const THREADS = { count: 26, every: TILE / 26 } as const;

export const crystalCaverns: LivingScene = (set) => {
  set.sky('#1a1746', '#2c2b70', '#1b1a4a');
  set.layer(PACE.far, (g) => {
    ridge(g, { y: 560, h: 190, w: 130, seed: 9, top: '#3a3a8c', bottom: '#25246a', sharp: true });
    teeth(g, { y: 60, count: 36, long: 120, top: '#16133c', tip: '#35348a', seed: 5 });
  });
  const beams = set.live();
  set.layer(PACE.near, (g) => {
    teeth(g, { y: 30, count: 25, long: 150, top: '#0e0c2a', tip: '#262560', seed: 8 });
    everywhere(g, () => BUNCHES.forEach(([x, y, scale, colour, way]) => bunch(g, x, y, scale, colour, way)));
    // In front of their feet.
    ridge(g, { ...FLOOR, top: '#2a2968', bottom: '#181742', rim: 'rgba(150,170,255,.35)' });
  });
  const shining = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    beams.begin().beams(t, width * 0.55, -140, 7, 900, 0.9, 0xbed2ff, 0.28);

    shining.begin();
    const near = (x: number) => passing(x, PACE.near, scroll);
    BUNCHES.forEach(([x, y, scale, colour, way], i) => shining.glow(near(x), y - 44 * scale * way, 187 * scale, gemColour(colour).glow, 0.4 + 0.35 * sin(t * 1.3 + i * 1.7)));
    for (let i = 0; i < 24; i++) {
      const [x, y, , , way] = BUNCHES[i % BUNCHES.length]!;
      const a = max(0, sin(t * 2 + i * 2.6)) ** 5;
      if (a > 0.03) twinkle(shining, near(x) + (hash(i) - 0.5) * 120, y - 44 * way + (hash(i + 9) - 0.5) * 100, 13 * a, a);
    }
    for (let i = 0; i < THREADS.count; i++) {
      const [x, top] = [near(i * THREADS.every), 70 + hash(i + 2) * 50];
      const end = top + 30 + hash(i) * 90 + sin(t + i) * 4;
      shining.line([[x, top], [x, end]], 0x96e6ff, 1.5, 0.16);
      shining.glow(x, end, 9, 0x8cf5ff, 0.35 + 0.3 * sin(t * 1.4 + i));
    }

    front.begin();
    front.drift(t, { width, slide: scroll }, 32, 9, -11, 4, (x, y, size, i) => {
      const a = 0.5 + 0.5 * sin(t * 1.8 + i * 2);
      front.glow(x, y, 12 * size, GEMS[i % 4]!.glow, 0.55 * a);
      front.dot(x, y, 1.5 * size + 0.5, 0xffffff, a);
    });
    front.vignette(width, 0x050323, 0.5);
  };
};

function twinkle(live: LiveLayer, x: number, y: number, size: number, alpha: number): void {
  live.line([[x - size, y], [x + size, y]], 0xffffff, 2, alpha);
  live.line([[x, y - size], [x, y + size]], 0xffffff, 2, alpha);
}

/** Rock hanging from the roof. It joins up with itself. */
function teeth(g: Ctx, { y, count, long, top, tip, seed }: { y: number; count: number; long: number; top: string; tip: string; seed: number }): void {
  const r = rng(seed);
  const root = (x: number) => y + rolling((x + TILE) % TILE, 200, seed, TILE) * 60;
  const points: [number, number][] = [[0, 0], [0, root(0)]];
  for (let i = 0; i < count; i++) {
    const x = (i / count) * TILE;
    points.push([x + 4, root(x)], [x + 14 + r() * 12, y + 20 + r() * long + (r() < 0.25 ? long * 0.7 : 0)], [x + 38, root(x + 38)]);
  }
  points.push([TILE, root(0)], [TILE, 0]);
  poly(g, points, fade(g, 0, y + long * 1.5, top, tip));
}

function bunch(g: Ctx, x: number, y: number, scale: number, colour: number, way: 1 | -1): void {
  LEANS.forEach((lean, i) => gem(g, x + lean * 34 * scale, y, gemHeight(x, i) * scale, (way > 0 ? 0 : PI) + lean * way, colour + (i === 3 ? 1 : 0)));
}

function gem(g: Ctx, x: number, y: number, h: number, turn: number, colour: number): void {
  const { light, dark } = gemColour(colour);
  const { shape, lit, shaded } = facets(h);
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  poly(g, shape, fade(g, -h, 0, light, dark));
  poly(g, lit, 'rgba(255,255,255,.38)');
  poly(g, shaded, 'rgba(0,0,50,.25)');
  g.restore();
}
