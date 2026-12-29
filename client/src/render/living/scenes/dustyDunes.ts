/** Dusty Dunes: striped mesas, a pyramid, a low sun, sand on the wind, and a tumbleweed. */
import { rng } from '../noise.ts';
import { ARTBOARD_HEIGHT, TILE, everywhere, fade, haze, line, poly, ridge, skyline, type Ctx } from '../paint.ts';
import { wrap } from '../noise.ts';
import type { LivingScene } from '../scene.ts';

const { sin, abs, PI } = Math;
const NEAR_DUNE = { y: 592, h: 120, w: 340, seed: 14 } as const;
const NEAR_PACE = 0.3;

/** A flat-topped mountain in stripes of rock. */
function mesa(g: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  const r = rng(seed);
  const shape = new Path2D();
  const corners = [[-26, 0], [6, 0.42], [w * 0.1, 0.45], [w * 0.14, 1], [w * 0.8, 0.97], [w * 0.86, 0.5], [w - 4, 0.46], [w + 30, 0]] as const;
  corners.forEach(([dx, up], i) => (i ? shape.lineTo(x + dx, y - h * up) : shape.moveTo(x + dx, y - h * up)));
  shape.closePath();
  g.save();
  g.fillStyle = fade(g, y - h, y, '#e58a5e', '#c9664d');
  g.fill(shape);
  g.clip(shape);
  for (let i = 0; i < 13; i++) {
    g.fillStyle = ['rgba(255,220,170,.28)', 'rgba(130,40,40,.20)', 'rgba(255,170,110,.22)'][i % 3]!;
    g.fillRect(x - 40, y - h + (i * h) / 13 + r() * 5, w + 90, 4 + r() * 8);
  }
  for (let i = 0; i < 16; i++) {
    const at = x + r() * w;
    line(g, [[at, y - h], [at + 5, y]], 'rgba(100,30,40,.16)', 3 + r() * 9);
  }
  g.fillStyle = 'rgba(90,25,60,.22)';
  g.fillRect(x + w * 0.62, y - h, w, h);
  g.restore();
}

function pyramid(g: Ctx): void {
  poly(g, [[640, 470], [820, 246], [1010, 470]], fade(g, 246, 470, '#f3c078', '#dca158'));
  poly(g, [[820, 246], [1010, 470], [884, 470]], 'rgba(120,60,30,.33)');
  g.save();
  const shape = new Path2D('M640 470L820 246L1010 470Z');
  g.clip(shape);
  for (let y = 262; y < 470; y += 13) {
    line(g, [[620, y], [1020, y]], 'rgba(120,70,30,.22)', 2);
    for (let x = 620 + (y % 26 ? 0 : 12); x < 1020; x += 25) line(g, [[x, y], [x, y + 13]], 'rgba(120,70,30,.16)', 2);
  }
  g.restore();
}

export const dustyDunes: LivingScene = (set) => {
  set.sky('#ff9d5c', '#ffd08a', '#fff0cc');
  const sun = set.live();
  set.layer(0.05, (g) => {
    ridge(g, { y: 440, h: 100, w: 150, seed: 5, top: '#f0a87a', bottom: '#f7cd9a', patches: 80 });
    everywhere(g, () => {
      mesa(g, 20, 440, 280, 200, 2);
      mesa(g, 420, 440, 150, 170, 3);
      mesa(g, 1200, 440, 210, 140, 7);
    });
    haze(g, 440, 60, '255,232,185', 0.85);
    g.fillStyle = '#f7cd9a';
    g.fillRect(0, 440, TILE, ARTBOARD_HEIGHT);
  });
  const birds = set.live();
  set.layer(0.12, (g) => {
    pyramid(g);
    ridge(g, { y: 500, h: 110, w: 300, seed: 9, top: '#f9d08a', bottom: '#eeb264', rim: 'rgba(255,250,215,.9)', patches: 55 });
  });
  const shimmer = set.live();
  set.layer(NEAR_PACE, (g) => {
    const f = ridge(g, { ...NEAR_DUNE, top: '#f5bd6c', bottom: '#df9440', rim: 'rgba(255,244,195,.95)', patches: 40 });
    for (let j = 1; j < 12; j++) {
      const ripple: [number, number][] = [];
      // A whole number of ripples in each tile.
      for (let x = 0; x <= TILE; x += 10) ripple.push([x, f(x) + j * 13 + sin((x / TILE) * 2 * PI * 12 + j * 1.7) * 3]);
      line(g, ripple, j % 2 ? 'rgba(160,85,25,.16)' : 'rgba(255,240,190,.22)', 3);
    }
  });
  const near = set.live();
  const front = set.live(set.front);
  const dune = skyline(NEAR_DUNE);

  return ({ time: t, width, scroll }) => {
    const sunX = width * 0.75;
    sun.begin().glow(sunX, 230, 430 * (1 + 0.03 * sin(t)), 0xfffacd, 1);
    sun.beams(t, sunX, 230, 16, 700, 2 * PI, 0xfffad2, 0.28);
    sun.dot(sunX, 230, 66, 0xfffbe2);
    birds.begin().birds(((300 + 16 * t) % (width + 400)) - 200, 170, t, 3, 1, 0x8a4a3a, 1.1);
    shimmer.begin();
    for (let i = 0; i < 6; i++) shimmer.g.rect(0, 448 + i * 9 + sin(t * 2.4 + i) * 4, width, 5).fill({ color: 0xfff8d7, alpha: 0.13 + 0.08 * sin(t * 3 + i) });

    // A tumbleweed bowling over the near dunes.
    near.begin();
    const x = wrap(t * 150 - scroll * NEAR_PACE * 0.5, -80, width + 700);
    const y = dune(x + scroll * NEAR_PACE) - 20 - abs(sin(t * 3.1)) * 46;
    for (let i = 0; i < 9; i++) {
      const a = t * 5 + i * 0.7;
      near.g.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 5, i % 2 ? 22 : 14, i % 2 ? 13 : 21).stroke({ color: i % 2 ? 0xa8763a : 0x7d5226, width: 3, alpha: 0.9 });
    }

    front.begin();
    const view = { width, slide: scroll * 0.3 };
    front.drift(t, view, 90, 250, 18, 4, (px, py, z) => front.line([[px, py], [px - 22 * z, py - 2]], 0xfff0c8, 1 + z * 1.8, 0.5 * z));
    for (let i = 0; i < 4; i++) {
      const gust = wrap(i * 420 + t * 120 - scroll * 0.3, -400, width + 400);
      const puff = front;
      puff.glow(gust, 420 + i * 95 + sin(t + i) * 16, 300, 0xffe6af, 0.26);
    }
    front.vignette(width, 0x8c3c0a, 0.28);
  };
};
