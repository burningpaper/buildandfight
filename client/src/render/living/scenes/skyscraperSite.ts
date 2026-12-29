/**
 * Skyscraper Site: a big city at dusk. A huge low sun in a sky from purple to
 * peach, three rows of towers with their windows lit, an airship, birds,
 * searchlights and a welder's sparks.
 *
 * This is the one level that goes up, so here the scenery sinks as you climb:
 * the near towers fastest and the sun hardly at all. By the top you look down
 * on the roofs, and there are clouds below you.
 */
import type { Texture } from 'pixi.js';
import { hash, rng, wrap } from '../noise.ts';
import { ARTBOARD_HEIGHT, TILE, cloud, dot, everywhere, fade, glow, haze, paint, type Ctx } from '../paint.ts';
import type { LivingScene } from '../scene.ts';

const { sin, cos, PI, floor } = Math;

/** How far each thing sinks for every metre climbed, artboard px. The top floor is about 100 m up. */
const SINKS = { sun: 0.7, clouds: 1.5, far: 1.9, mid: 3.3, near: 5.2, lowClouds: 7 } as const;
const PACE = { sun: 0.01, far: 0.08, mid: 0.2, near: 0.38 } as const;
const SUN = { x: 330, y: 400 } as const;
const LIT = ['#ffd98a', '#ffe9b8', '#ffb978'] as const;
const CLOUDS = [
  { x: 80, y: 230, size: 1.5, speed: 7, alpha: 0.9, kind: 0 },
  { x: 560, y: 180, size: 1.1, speed: 10, alpha: 0.85, kind: 1 },
  { x: 980, y: 290, size: 1.7, speed: 8, alpha: 0.9, kind: 0 },
  { x: 330, y: 330, size: 1, speed: 12, alpha: 0.8, kind: 1 },
] as const;
/** Clouds that come down past you on the way up: their height at street level is far above the screen. */
const LOW_CLOUDS = [
  { x: 200, y: -60, size: 2.2, speed: 9 },
  { x: 900, y: -170, size: 2.6, speed: 7 },
  { x: 1500, y: -20, size: 2.3, speed: 11 },
  { x: 600, y: -330, size: 1.8, speed: 13 },
] as const;

interface Row {
  seed: number;
  /** Where their feet are, and how tall they are above that. */
  y: number;
  low: number;
  high: number;
  wide: number;
  top: string;
  bottom: string;
  /** The share of windows that are lit; none are drawn without it. */
  lit?: number;
}

/** One row of towers, all the way down: when it sinks there's always more tower. */
function towers(g: Ctx, { seed, y, low, high, wide, top, bottom, lit }: Row): void {
  everywhere(g, () => {
    const r = rng(seed);
    const every = TILE / Math.round(TILE / (wide * 1.05));
    for (let x = 0; x < TILE - 1; x += every) {
      const w = wide * (0.72 + r() * 0.42);
      const h = low + r() * (high - low);
      const roof = y - h;
      g.fillStyle = fade(g, roof, ARTBOARD_HEIGHT, top, bottom);
      g.fillRect(x, roof, w, ARTBOARD_HEIGHT - roof);
      const shape = r();
      if (shape < 0.3) g.fillRect(x + w * 0.2, roof - 18, w * 0.6, 20);
      else if (shape < 0.5) g.fillRect(x + w * 0.46, roof - 46, 4, 48);
      else if (shape < 0.62) {
        g.beginPath();
        g.moveTo(x, roof + 1);
        g.lineTo(x + w / 2, roof - 34);
        g.lineTo(x + w, roof + 1);
        g.fill();
      }
      if (lit) windows(g, r, x, roof, w, lit);
    }
  });
}

function windows(g: Ctx, r: () => number, x: number, roof: number, w: number, lit: number): void {
  const across = floor((w - 14) / 20);
  const inset = (w - across * 20 + 10) / 2;
  for (let row = 0; roof + 18 + row * 25 < ARTBOARD_HEIGHT; row++) {
    for (let i = 0; i < across; i++) {
      const on = r() < lit;
      g.fillStyle = on ? LIT[floor(r() * LIT.length)]! : 'rgba(20,12,50,.35)';
      g.globalAlpha = on ? 0.55 + r() * 0.45 : 1;
      g.fillRect(x + inset + i * 20, roof + 18 + row * 25, 10, 15);
    }
  }
  g.globalAlpha = 1;
}

function sunDisc(): Texture {
  return paint(960, 960, (g) => {
    glow(g, 480, 480, 470, '255,225,160', 0.95);
    dot(g, 480, 480, 84, '#fff0c6');
  }, { scale: 0.75 });
}

export const skyscraperSite: LivingScene = (set) => {
  set.sky('#2f2a78', '#c9558c', '#ffb886');
  const sun = set.keep(sunDisc());
  const kinds = [set.keep(cloud(4, '#ffe3cf', '#f7a99a', '#b96a9a')), set.keep(cloud(9, '#ffd6c4', '#e78f98', '#9a5a98'))];
  const sky = set.live();
  const far = set.layer(PACE.far, (g) => {
    towers(g, { seed: 3, y: 560, low: 120, high: 330, wide: 60, top: '#a4609a', bottom: '#ef9a8f' });
    haze(g, 520, 160, '255,170,140', 0.6);
  });
  const lights = set.live();
  const mid = set.layer(PACE.mid, (g) => {
    towers(g, { seed: 11, y: 610, low: 70, high: 290, wide: 92, top: '#57418f', bottom: '#8a5796', lit: 0.45 });
    haze(g, 640, 140, '255,170,140', 0.28);
  });
  const near = set.layer(PACE.near, (g) => towers(g, { seed: 23, y: 780, low: 70, high: 250, wide: 124, top: '#33296b', bottom: '#241c52', lit: 0.5 }));
  const over = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll, climb }) => {
    far.y = 1 + climb * SINKS.far;
    mid.y = 1 + climb * SINKS.mid;
    near.y = 1 + climb * SINKS.near;

    sky.begin();
    sky.stamp(sun, SUN.x + width * 0.12 - scroll * PACE.sun * 0.2, SUN.y + climb * SINKS.sun, 960, 960);
    for (const { x, y, size, speed, alpha, kind } of CLOUDS) {
      const texture = kinds[kind]!;
      const at = wrap(x + t * speed - scroll * 0.03, -360, width + 360);
      sky.stamp(texture, at, y + climb * SINKS.clouds + sin(t * 0.3 + x) * 4, texture.width * 0.5 * size, texture.height * 0.5 * size, alpha);
    }
    sky.birds(wrap(t * 34 - scroll * 0.05, -200, width + 200), 250 + sin(t * 0.4) * 24, t, 7, 1, 0x3a2560, 0.8);

    lights.begin();
    // Searchlights, from behind the middle row of towers.
    for (let i = 0; i < 3; i++) {
      const x = wrap(260 + i * 520 - scroll * 0.14, -200, width + 200);
      const turn = -PI / 2 + sin(t * 0.32 + i * 2.1) * 0.5;
      const foot = 640 + climb * SINKS.mid;
      for (const [spread, alpha] of [[0.075, 0.07], [0.035, 0.1]] as const) {
        const end = (side: number) => [x + cos(turn + side * spread) * 760, foot + sin(turn + side * spread) * 760];
        lights.g.poly([x, foot, ...end(-1), ...end(1)]).fill({ color: 0xfff0c6, alpha });
      }
    }
    airship(lights, wrap(1100 - t * 13 - scroll * 0.06, -260, width + 260), 190 + climb * SINKS.clouds + sin(t * 0.5) * 8, t);

    over.begin();
    // Traffic, far below.
    const street = 815 + climb * SINKS.near;
    for (let i = 0; street < ARTBOARD_HEIGHT + 20 && i < 16; i++) {
      const away = i % 2 === 0;
      const x = wrap(hash(i) * (width + 80) + t * (away ? 46 : -58) * (0.7 + hash(i + 9) * 0.5) - scroll * PACE.near, -40, width + 40);
      over.dot(x, street + (away ? 0 : 9), 3, away ? 0xff5a5a : 0xfff0c6, 0.95);
      over.dot(x + 9, street + (away ? 0 : 9), 3, away ? 0xff5a5a : 0xfff0c6, 0.95);
    }
    for (const { x, y, size, speed } of LOW_CLOUDS) {
      const texture = kinds[0]!;
      const at = wrap(x + t * speed - scroll * 0.5, -500, width + 500);
      over.stamp(texture, at, y + climb * SINKS.lowClouds, texture.width * 0.5 * size, texture.height * 0.5 * size, 0.62);
    }

    front.begin();
    weld(front, t, wrap(width * 0.8 - scroll * 0.3, -100, width + 700));
    front.drift(t, { width, slide: scroll * 0.25 }, 26, 9, -7, 4, (x, y, close) => front.dot(x, y, close * 2, 0xffd9b0, 0.4));
    front.vignette(width, 0x14083c, 0.45);
  };
};

type Live = ReturnType<Parameters<LivingScene>[0]['live']>;

function airship(layer: Live, x: number, y: number, t: number): void {
  layer.g.roundRect(x - 26, y + 24, 52, 17, 7).fill(0x4a3470);
  layer.g.poly([x + 66, y, x + 104, y - 26, x + 100, y + 26]).fill(0xb4527f);
  layer.oval(x, y, 88, 28, 0xe8837f);
  layer.oval(x - 6, y - 8, 70, 13, 0xffc0a0, 0.55);
  if (sin(t * 4) > 0.2) layer.glow(x, y + 44, 13, 0xff5a5a, 1);
}

/** Every few seconds somebody welds something, up above. */
function weld(layer: Live, t: number, x: number): void {
  const u = (t % 5.2) / 1.5;
  if (u >= 1) return;
  const flicker = 0.6 + 0.4 * sin(t * 47);
  layer.glow(x, 96, 60, 0xbfe6ff, 0.7 * flicker * (1 - u));
  for (let i = 0; i < 12; i++) {
    const v = (u * 2 + hash(i)) % 1;
    const angle = (0.15 + hash(i + 20) * 0.7) * PI;
    const far = 40 + hash(i + 40) * 70;
    layer.dot(x + cos(angle) * far * v, 96 + sin(angle) * far * 0.5 * v + 120 * v * v, 2.4 * (1 - v) + 0.6, 0xffe066, 1 - v);
  }
}

