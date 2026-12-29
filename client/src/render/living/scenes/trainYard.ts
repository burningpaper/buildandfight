/**
 * Train Yard: a big pale sun going down in an orange sky, a town of
 * terracotta blocks in front of it, and a long steel viaduct with a little
 * train puffing over it.
 *
 * The viaduct is far off, hazy and thin, so nobody takes it for the bridge
 * you drive on, which is dark and solid.
 */
import type { Texture } from 'pixi.js';
import type { LiveLayer } from '../live.ts';
import { rng, wrap } from '../noise.ts';
import { ARTBOARD_HEIGHT, TILE, cloud, everywhere, fade, haze, line, oval, paint, poly, ridge, type Ctx } from '../paint.ts';
import type { LivingScene } from '../scene.ts';
import { cloudsAdrift, type CloudPlace } from './shared.ts';

const { sin, floor } = Math;
const PACE = { sun: 0.01, mesas: 0.05, town: 0.1, near: 0.16, viaduct: 0.24, bank: 0.34 } as const;

/** The design's sun, a fifth of the way along. */
const SUN = { x: 252, y: 334, r: 84, colour: 0xfff0c8 } as const;
const CLOUDS: readonly CloudPlace[] = [[100, 170, 1.15, 5, 0.9], [560, 235, 0.85, 7, 0.85], [960, 150, 1.4, 4, 0.9], [1330, 260, 0.7, 6, 0.75]];

const TOWN_FOOT = 520;
/** The rail on top of the far viaduct. */
const VIADUCT = { rail: 452, deep: 24, foot: 640, every: 280 } as const;
const LITTLE_TRAIN = { speed: 46, long: 330, every: 2600 } as const;
/** Every lit window is one of these; the rest are dark. */
const LIT = '#ffe08a';

interface TownLook {
  seed: number;
  /** Blocks across one tile, and how tall they are. */
  blocks: number;
  low: number;
  high: number;
  top: string;
  foot: string;
  /** Windows, or a plain shape against the sky. */
  windows: boolean;
}

/** Square blocks of all heights, side by side, as in the design. */
function town(g: Ctx, { seed, blocks, low, high, top, foot, windows }: TownLook): void {
  const every = TILE / blocks;
  everywhere(g, () => {
    const r = rng(seed);
    for (let i = 0; i < blocks; i++) {
      const [x, width, height] = [i * every + r() * 14, every * (0.8 + r() * 0.4), low + r() * (high - low)];
      const roof = TOWN_FOOT - height;
      g.fillStyle = fade(g, roof, TOWN_FOOT, top, foot);
      g.fillRect(x, roof, width, height + ARTBOARD_HEIGHT);
      // The side the sun is on.
      g.fillStyle = 'rgba(255,214,150,.22)';
      g.fillRect(x, roof, 5, height);
      if (!windows) continue;
      g.fillStyle = '#8a4148';
      g.fillRect(x - 3, roof - 6, width + 6, 8);
      if (r() < 0.45) g.fillRect(x + width * (0.2 + r() * 0.4), roof - 30, 13, 26);
      paintWindows(g, x, roof, width, height, r);
    }
  });
}

function paintWindows(g: Ctx, x: number, roof: number, width: number, height: number, r: () => number): void {
  const columns = floor((width - 14) / 19);
  const left = x + (width - columns * 19 + 9) / 2;
  for (let row = 0; roof + 18 + row * 25 < roof + height - 10; row++) {
    for (let column = 0; column < columns; column++) {
      g.fillStyle = r() < 0.36 ? LIT : 'rgba(110,48,62,.75)';
      g.fillRect(left + column * 19, roof + 16 + row * 25, 9, 12);
    }
  }
}

/** Flat-topped hills of red rock. */
function mesas(g: Ctx): void {
  everywhere(g, () => {
    for (const [x, wide, height] of [[150, 260, 150], [620, 190, 205], [900, 330, 120], [1330, 240, 180]] as const) {
      const top = TOWN_FOOT - height;
      const slope = height * 0.32;
      poly(g, [[x - slope, TOWN_FOOT + 60], [x, top + 26], [x + 12, top], [x + wide - 16, top], [x + wide, top + 22], [x + wide + slope, TOWN_FOOT + 60]], fade(g, top, TOWN_FOOT, '#f0a07c', '#f6b98f'));
      for (const down of [26, 52, 84]) line(g, [[x - down * 0.2, top + down], [x + wide + down * 0.2, top + down + 3]], 'rgba(200,95,75,.22)', 5);
    }
  });
  haze(g, TOWN_FOOT, 120, '255,216,160', 0.65);
}

/** Thin pale steel, a long way off. */
function viaduct(g: Ctx): void {
  const { rail, deep, foot, every } = VIADUCT;
  everywhere(g, () => {
    for (let x = 40; x < TILE; x += every) {
      g.fillStyle = fade(g, rail, foot, '#b98f97', '#c98a80');
      g.fillRect(x, rail + deep, 15, foot - rail);
      line(g, [[x + 15, rail + deep + 52], [x + 62, rail + deep]], '#b98f97', 5);
      line(g, [[x, rail + deep + 52], [x - 47, rail + deep]], '#b98f97', 5);
    }
  });
  g.fillStyle = fade(g, rail, rail + deep, '#c39aa0', '#a87a85');
  g.fillRect(0, rail, TILE, deep);
  g.fillStyle = '#f0cdbb';
  g.fillRect(0, rail, TILE, 4);
}

/** The cutting the railway runs along: red earth, in layers, with bushes along its foot. */
function bank(g: Ctx): void {
  const top = ridge(g, { y: 610, h: 34, w: 300, seed: 6, top: '#b8604a', bottom: '#7f3a33', patches: 60, rim: 'rgba(255,205,150,.55)' });
  everywhere(g, () => {
    const r = rng(23);
    for (let i = 0; i < 60; i++) {
      const x = r() * TILE;
      const y = top(wrap(x, 0, TILE)) + 34 + r() * 150;
      line(g, [[x, y], [x + 50 + r() * 120, y + 3]], r() < 0.5 ? 'rgba(80,25,25,.2)' : 'rgba(255,190,140,.13)', 5);
    }
    for (let i = 0; i < 22; i++) {
      const x = r() * TILE;
      const y = top(wrap(x, 0, TILE)) + 4;
      for (const [dx, dy, a, colour] of [[-14, 0, 17, '#5f5a38'], [13, -2, 20, '#6d6a3e'], [0, -9, 16, '#94894a']] as const) oval(g, x + dx, y + dy, a, a * 0.7, colour);
    }
  });
}

const LITTLE = { width: 340, height: 60 } as const;

/** The far-off train: an engine and four wagons, in the colours of the evening. */
function littleTrain(g: Ctx): void {
  const foot = LITTLE.height - 8;
  g.fillStyle = '#a2646c';
  [0, 58, 116, 174].forEach((x) => g.fillRect(x + 4, foot - 25, 50, 22));
  g.fillRect(234, foot - 34, 32, 31);
  g.fillRect(264, foot - 24, 52, 21);
  g.fillRect(300, foot - 42, 9, 20);
  g.fillStyle = '#87505c';
  g.fillRect(230, foot - 38, 40, 6);
  g.fillRect(296, foot - 44, 17, 5);
  g.fillStyle = '#ffe08a';
  g.fillRect(241, foot - 28, 16, 11);
  for (let x = 14; x < 310; x += 19) oval(g, x, foot, 6, 6, '#87505c');
}

function drawLittleTrain(live: LiveLayer, texture: Texture, t: number, width: number, scroll: number): void {
  const x = wrap(t * LITTLE_TRAIN.speed - scroll * PACE.viaduct, -LITTLE_TRAIN.long, LITTLE_TRAIN.every);
  if (x > width + LITTLE_TRAIN.long) return;
  live.smoke(t, x + 134, VIADUCT.rail - 46, 6, -92, -44, 0xfff4e8, 0.5, 6, 20);
  live.stamp(texture, x, VIADUCT.rail - LITTLE.height / 2 + 6, LITTLE.width, LITTLE.height);
}

export const trainYard: LivingScene = (set) => {
  set.sky('#ff9160', '#ffab76', '#ffc98f', '#ffdca0', '#ffdca0');
  const sky = set.live();
  const clouds = [set.keep(cloud(2, '#fff3d6', '#ffcf9a', '#f5a88c')), set.keep(cloud(6, '#fff3d6', '#ffc58f', '#ee9a8a'))];
  set.layer(PACE.mesas, mesas);
  set.layer(PACE.town, (g) => {
    town(g, { seed: 3, blocks: 19, low: 70, high: 235, top: '#e38a6c', foot: '#eda07c', windows: false });
    haze(g, TOWN_FOOT, 90, '255,200,140', 0.5);
  });
  set.layer(PACE.near, (g) => town(g, { seed: 7, blocks: 24, low: 30, high: 165, top: '#c8604f', foot: '#d9785c', windows: true }));
  const rails = set.live();
  set.layer(PACE.viaduct, viaduct);
  set.layer(PACE.bank, bank);
  const front = set.live(set.front);
  const train = set.keep(paint(LITTLE.width, LITTLE.height, littleTrain));

  return ({ time: t, width, scroll }) => {
    sky.begin();
    const x = SUN.x - scroll * PACE.sun;
    sky.glow(x, SUN.y, 430, 0xfff0b9, 0.85);
    sky.beams(t, x, SUN.y, 14, 660, 6.28, 0xfff0be, 0.18);
    cloudsAdrift(sky, clouds, t, width, scroll * 0.03, CLOUDS);
    // The sun is a flat pale disc: in front of the glow, behind the town.
    sky.dot(x, SUN.y, SUN.r, SUN.colour);
    rails.begin();
    drawLittleTrain(rails, train, t, width, scroll);
    if (width > 0) birds(sky, t, width);
    front.begin();
    front.drift(t, { width, slide: scroll * 0.3 }, 26, -14, -9, 8, (px, py, near, i) => front.dot(px, py, 0.8 + near * 1.7, 0xfff0cf, 0.25 + 0.25 * sin(t * 1.2 + i * 2.1)));
    front.vignette(width, 0x461432, 0.3);
  };
};

function birds(live: LiveLayer, t: number, width: number): void {
  live.birds(wrap(width * 0.7 - t * 17, -120, width + 120), 150, t, 5, -1, 0x9a4f52, 0.8);
}
