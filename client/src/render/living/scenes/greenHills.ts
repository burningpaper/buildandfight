/** Green Hills: snowy mountains, a windmill, trees leaning in the breeze, birds and butterflies. */
import { rng } from '../noise.ts';
import { TILE, cloud, everywhere, haze, leafyTree, oval, ridge, skyline } from '../paint.ts';
import { passing, type LivingScene } from '../scene.ts';
import { cloudsAdrift } from './shared.ts';

const { sin, abs, PI } = Math;
const MEADOW = { y: 540, h: 150, w: 260, seed: 8 } as const;
const NEAR_HILL = { y: 640, h: 130, w: 330, seed: 12 } as const;
const PACE = { mountains: 0.04, meadow: 0.12, near: 0.28 } as const;
/** Where trees stand along the near hill, how big, and which of the two they are. */
const TREES = [[50, 0.95, 0], [240, 0.6, 1], [655, 0.78, 1], [1140, 1.05, 0], [1420, 0.7, 1]] as const;
const BUTTERFLIES = [0xff8a3d, 0xffe04d, 0xff7ac0, 0xffffff] as const;

export const greenHills: LivingScene = (set) => {
  set.sky('#4fb4f0', '#a5e0fb', '#eefbff');
  const clouds = [1, 2, 3].map((seed) => set.keep(cloud(seed)));
  const trees = [4, 5].map((seed) => set.keep(leafyTree(seed, '#1c6b4a', '#2f9d63', '#7fd98c', '#7a4a2c')));
  const sun = set.live();
  set.layer(PACE.mountains, (g) => {
    ridge(g, { y: 470, h: 210, w: 210, seed: 3, top: '#a9d2ec', bottom: '#cfeaf2', sharp: true, snow: 'rgba(255,255,255,.85)', snowLine: 345 });
    haze(g, 470, 90, '235,250,255', 0.7);
  });
  const birds = set.live();
  set.layer(PACE.meadow, (g) => {
    const f = ridge(g, { ...MEADOW, top: '#7ccfa0', bottom: '#4fb383', rim: 'rgba(255,255,220,.5)' });
    everywhere(g, () => {
      const r = rng(2);
      for (let i = 0; i < 60; i++) {
        const x = r() * TILE;
        const y = f(x) + 14 + r() * 50;
        oval(g, x, y, 13 + r() * 12, 9 + r() * 8, '#3f9f72');
        oval(g, x - 4, y - 4, 7, 5, '#8fdca4');
      }
    });
    haze(g, 560, 60, '220,255,225', 0.4);
  });
  const mill = set.live();
  set.layer(PACE.near, (g) => ridge(g, { ...NEAR_HILL, top: '#58bf6f', bottom: '#2f9a58', rim: 'rgba(240,255,170,.75)' }));
  const wood = set.live();
  const front = set.live(set.front);
  const meadow = skyline(MEADOW);
  const hill = skyline(NEAR_HILL);

  return ({ time: t, width, scroll }) => {
    const sunX = width * 0.47;
    sun.begin().glow(sunX, 150, 330, 0xfff4b4, 0.95);
    sun.beams(t, sunX, 150, 12, 620, 6.2, 0xfffac8, 0.22);
    sun.dot(sunX, 150, 50, 0xfff6c9);
    birds.begin();
    cloudsAdrift(birds, clouds, t, width, scroll * 0.03, [[60, 210, 1.1, 9, 1], [470, 270, 0.7, 6, 0.85], [900, 260, 1.3, 11, 0.95], [1300, 180, 0.8, 7, 0.8]]);
    birds.birds(((200 + 34 * t) % (width + 400)) - 200, 320, t, 5, 1, 0x3a5f7d, 0.8);

    mill.begin();
    const millX = passing(1010, PACE.meadow, scroll);
    drawMill(mill, millX, meadow(1010) + 8, t);

    wood.begin();
    for (const [x, size, which] of TREES) {
      for (const at of [x, x + TILE]) {
        const place = passing(at, PACE.near, scroll);
        if (place > width + 150) continue;
        const tree = wood.stamp(trees[which]!, place, hill(x) + 14, 220 * size, 280 * size);
        tree.anchor.set(0.5, 1);
        tree.skew.x = -sin(t * 1.1 + x) * 0.035;
      }
    }

    front.begin();
    front.drift(t, { width, slide: scroll * 0.25 }, 26, 16, 5, 3, (x, y, near) => front.dot(x, y, 1.6 + near * 2, 0xffffd2, 0.35 + 0.3 * sin(t * 2 + x)));
    BUTTERFLIES.forEach((colour, i) => {
      const x = passing(170 + i * 420 + sin(t * 0.7 + i * 2) * 60, 0.9, scroll);
      const y = 500 - i * 18 + sin(t * 1.7 + i) * 26;
      const wing = abs(sin(t * 9 + i)) * 9 + 2;
      front.oval(x - wing * 0.7, y, wing, 7, colour);
      front.oval(x + wing * 0.7, y, wing, 7, colour);
    });
  };
};

function drawMill(live: ReturnType<Parameters<LivingScene>[0]['live']>, x: number, y: number, t: number): void {
  const { g } = live;
  g.poly([x - 15, y, x - 9, y - 82, x + 9, y - 82, x + 15, y]).fill(0xf7f3e6);
  g.poly([x, y, x, y - 82, x + 9, y - 82, x + 15, y]).fill(0xd5cdb8);
  g.poly([x - 13, y - 80, x, y - 98, x + 13, y - 80]).fill(0xd95b45);
  for (let i = 0; i < 4; i++) {
    const a = t * 0.7 + (i * PI) / 2;
    const at = (along: number, across: number): [number, number] => [x + Math.cos(a) * along - Math.sin(a) * across, y - 80 + Math.sin(a) * along + Math.cos(a) * across];
    g.poly([...at(3, -5), ...at(53, -5), ...at(53, 8), ...at(3, 8)]).fill(0xffffff);
    live.line([at(0, 0), at(54, 0)], 0x8a5a34, 3);
  }
}
