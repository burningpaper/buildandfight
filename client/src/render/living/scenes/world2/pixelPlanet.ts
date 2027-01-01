/**
 * Pixel Planet's backdrop, out of the design: a striped sun going down over
 * square hills and a neon town, space invaders marching about, and a glowing
 * floor rushing towards you. Everything is square, and moves in steps, as it
 * did in old video games.
 *
 * The invaders, their shots and the floating hearts are all far off behind
 * the road and a bit see-through, so that nobody dodges one.
 */
import type { LiveLayer } from '../../live.ts';
import { TAU, hash, rng, rolling, wrap } from '../../noise.ts';
import { ARTBOARD_HEIGHT, TILE, paint, type Ctx } from '../../paint.ts';
import { HEART, INVADERS, runsOf, tracePixels, type PixelPicture } from '../../../world2/pixelArt.ts';
import type { LivingScene } from '../../scene.ts';

const { sin, PI, floor, round, sqrt, min, max } = Math;

/** One dot of the picture, px. */
const P = 8;
const SKY = ['#120a3a', '#1a0f4c', '#25145f', '#341a72', '#4a2085', '#652893', '#86329c', '#ab3f9f', '#cf5298', '#ef6f8c'] as const;
const BAND = 58;
const STARS = 70;
const SUN = { y: 330, rows: 16, colours: [0xfff27a, 0xffd84d, 0xffb03a, 0xff7f5a, 0xff4fa8] } as const;
const HILLS_PACE = 0.12;
const TOWN = { pace: 0.25, every: 70, wide: 64, foot: 540 } as const;
const CLOUDS = [[90, 230], [420, 180], [860, 250], [1200, 200]] as const;
const INVADER_COLOURS = [0x7df3ff, 0xb6f22e, 0xffe45c] as const;
/** Where the marching invaders have got to, step by step. */
const MARCH = [0, 24, 48, 72, 48, 24] as const;
const FLOOR = { y: 556, pace: 0.4, lines: 34, across: 12 } as const;
const HEARTS = 10;

const snap = (v: number): number => round(v / P) * P;

/** The height of the square hills over their foot. */
const hillHeight = (x: number): number => snap(70 + rolling(x, 90, 4, TILE) * 130 + rolling(x, 34, 7, TILE) * 30);

function hills(g: Ctx): void {
  for (let x = 0; x < TILE; x += P) {
    const top = 520 - hillHeight(x);
    g.fillStyle = '#2a1a6b';
    g.fillRect(x, top, P, 580 - top);
    g.fillStyle = '#7df3ff';
    g.fillRect(x, top, P, P);
    if ((x / P) % 3) continue;
    g.fillStyle = '#3d2890';
    g.fillRect(x, top + 2 * P, P, 580 - top - 2 * P);
  }
}

function town(g: Ctx): void {
  const r = rng(6);
  for (let x = 0; x < TILE; x += TOWN.every) {
    const top = TOWN.foot - snap(60 + r() * 130);
    g.fillStyle = '#150c40';
    g.fillRect(x, top, TOWN.wide, 580 - top);
    g.fillStyle = '#ff4fa8';
    g.fillRect(x, top, TOWN.wide, 4);
    for (const side of [0, TOWN.wide - 4]) g.fillRect(x + side, top, 4, TOWN.foot - top);
    for (let y = top + 16; y < TOWN.foot - 10; y += 16) {
      for (let i = 0; i < 3; i++) {
        if (r() > 0.55) continue;
        g.fillStyle = r() < 0.5 ? '#ffe45c' : '#7df3ff';
        g.fillRect(x + 12 + i * 16, y, 8, 8);
      }
    }
  }
}

/** A cloud of blocks, 15 dots by 6. */
function blockCloud(g: Ctx): void {
  g.fillStyle = '#ffffff';
  for (const [x, y, wide, tall] of [[0, 3, 15, 2], [2, 1, 10, 2], [5, 0, 5, 1]] as const) g.fillRect(x * P, y * P, wide * P, tall * P);
  g.fillStyle = '#b9a6ff';
  g.fillRect(0, 5 * P, 15 * P, P);
}

/** A picture in white, four px to the dot, to tint as it's stamped. */
const whitePicture = (picture: PixelPicture) =>
  paint(picture[0]!.length * 4, picture.length * 4, (g) => {
    g.fillStyle = '#ffffff';
    for (const { x, y, long } of runsOf(picture)) g.fillRect(x * 4, y * 4, long * 4, 4);
  });

function stars({ g }: LiveLayer, t: number, width: number, scroll: number): void {
  for (const [one, color] of [[true, 0x7df3ff], [false, 0xffffff]] as const) {
    for (let i = 0; i < STARS; i++) {
      // A different few are out each moment.
      if ((i % 4 === 0) !== one || (floor(t * 3) + i) % 5 === 0) continue;
      g.rect(wrap(hash(i) * width - scroll * 0.02, 0, width), snap(hash(i + 20) * 380), P / 2, P / 2);
    }
    g.fill({ color, alpha: 0.9 });
  }
}

/** Rows of dots. Gaps in the lower half slide down it. */
function sun({ g }: LiveLayer, t: number, x: number): void {
  const r = SUN.rows * P;
  for (let row = -SUN.rows; row < SUN.rows; row++) {
    if (row > 0 && wrap(row - floor(t * 3), 0, 5) < 1 + row / 6) continue;
    const half = snap(sqrt(max(0, r * r - row * P * row * P)));
    g.rect(x - half, SUN.y + row * P, half * 2, P).fill(SUN.colours[min(4, floor((row + SUN.rows) / 6.5))]!);
  }
}

/** Lines running away to a point far off, and lines across them coming nearer and nearer. */
function neonFloor(layer: LiveLayer, t: number, width: number, scroll: number): void {
  const { g } = layer;
  const middle = width / 2;
  const deep = ARTBOARD_HEIGHT - FLOOR.y;
  g.rect(0, FLOOR.y, width, deep).fill(0x0d0730);
  const along = ((scroll * FLOOR.pace) / 26) % 1;
  for (let i = -FLOOR.lines; i <= FLOOR.lines; i++) g.moveTo(middle + (i - along) * 26, FLOOR.y).lineTo(middle + (i - along) * 190, ARTBOARD_HEIGHT);
  g.stroke({ color: 0xff4fc8, width: 2.5, alpha: 0.65 });
  for (let i = 0; i < FLOOR.across; i++) {
    const near = (i + ((t * 0.9) % 1)) / FLOOR.across;
    const y = FLOOR.y + near * near * (deep + 12);
    g.moveTo(0, y).lineTo(width, y).stroke({ color: 0x7df3ff, width: 1.5 + near * 3, alpha: 0.25 + near * 0.65 });
  }
  g.rect(0, FLOOR.y - 1, width, 3).fill(0xffffff);
}

export const pixelPlanet: LivingScene | null = (set) => {
  const bands = set.keep(paint(4, ARTBOARD_HEIGHT, (g) => SKY.forEach((colour, i) => {
    g.fillStyle = colour;
    g.fillRect(0, i * BAND, 4, ARTBOARD_HEIGHT);
  })));
  const cloudPicture = set.keep(paint(15 * P, 6 * P, blockCloud));
  const invaders = INVADERS.map((picture) => set.keep(whitePicture(picture)));
  const scanlines = set.keep(paint(4, ARTBOARD_HEIGHT, (g) => {
    g.fillStyle = 'rgba(0,0,30,.13)';
    for (let y = 0; y < ARTBOARD_HEIGHT; y += 6) g.fillRect(0, y, 4, 2.5);
  }));
  const sky = set.live();
  const sunLayer = set.live();
  set.layer(HILLS_PACE, hills, { top: 280, bottom: 580 });
  set.layer(TOWN.pace, town, { top: 340, bottom: 580 });
  const air = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const middle = width / 2;
    sky.begin().stamp(bands, middle, ARTBOARD_HEIGHT / 2, width, ARTBOARD_HEIGHT);
    stars(sky, t, width, scroll);
    sunLayer.begin().glow(middle, SUN.y, 300, 0xff9d5a, 0.5);
    sun(sunLayer, t, middle);

    air.begin();
    CLOUDS.forEach(([x, y], i) => air.stamp(cloudPicture, snap(wrap(x + i * 90 - t * (14 + i * 4) - scroll * 0.05, -140, width + 140)), y, 15 * P, 6 * P, 0.92));
    march(air, invaders, t, middle - 230);
    neonFloor(air, t, width, scroll);
    for (let i = 0; i < HEARTS; i++) {
      const up = (t * 0.1 + hash(i)) % 1;
      tracePixels(air.g, HEART, wrap(hash(i + 5) * width - scroll * 0.3, 0, width), ARTBOARD_HEIGHT - up * 900, 3).fill({ color: 0xff5f96, alpha: 0.5 * sin(up * PI) });
    }

    front.begin().stamp(scanlines, middle, ARTBOARD_HEIGHT / 2, width, ARTBOARD_HEIGHT);
    front.vignette(width, 0x0a0028, 0.45);
  };
};

/** Three rows of them, in step, and one shot falling. */
function march(layer: LiveLayer, pictures: readonly Parameters<LiveLayer['stamp']>[0][], t: number, left: number): void {
  const step = floor(t * 2);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 9; i++) {
      // There's always one or two missing.
      if (hash(i * 7 + row * 3 + floor(t / 9)) < 0.16) continue;
      layer.stamp(pictures[step % 2]!, left + i * 56 + MARCH[step % MARCH.length]!, 190 + row * 44, 36, 32, 0.5, INVADER_COLOURS[row]!);
    }
  }
  const shot = (t * 2) % 1;
  layer.g.rect(left + 50 + hash(step) * 380, 330 + shot * 200, 5, 18).fill({ color: 0xff4fa8, alpha: 0.7 * sin((shot * TAU) / 2) });
}
