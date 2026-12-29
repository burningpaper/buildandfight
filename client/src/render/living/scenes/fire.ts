/**
 * Two screens with a volcano on them: Dino Volcano, right underneath it, and
 * Clankosaurus's arena, further off.
 */
import { Sprite } from 'pixi.js';
import type { LiveLayer } from '../live.ts';
import { hash, rng } from '../noise.ts';
import { cloud, fade, haze, line, paint, poly, ridge } from '../paint.ts';
import type { LivingScene } from '../scene.ts';

const { sin, cos, PI, max, min, floor } = Math;
type Line = readonly (readonly [number, number])[];

/** The three streams down each volcano, in the design's px. */
const VOLCANO_STREAMS: Line[] = [
  [[640, 204], [626, 280], [600, 350], [606, 440], [560, 560], [540, 700]],
  [[676, 206], [668, 300], [694, 390], [676, 500], [700, 700]],
  [[712, 204], [742, 300], [738, 370], [790, 480], [830, 700]],
];
const ARENA_STREAMS: Line[] = [
  [[476, 254], [466, 330], [492, 400], [470, 500], [488, 660]],
  [[500, 256], [548, 360], [540, 430], [596, 520], [610, 660]],
  [[450, 256], [408, 350], [418, 420], [360, 520], [340, 660]],
];

/** Rocks thrown out of the crater, cooling as they fall. */
function thrownRocks(live: LiveLayer, time: number, x: number, y: number, look: { count: number; every: number; push: number; more: number; fall: number; big: number }): void {
  for (let i = 0; i < look.count; i++) {
    const u = (time * look.every + hash(i)) % 1;
    const a = -PI / 2 + (hash(i + 50) - 0.5) * 1.45;
    const v = look.push + hash(i + 9) * look.more;
    const [rx, ry] = [x + cos(a) * v * u, y + sin(a) * v * u + look.fall * u * u];
    const big = i % 9 === 0;
    if (big) live.glow(rx, ry, 26, 0xff9632, 0.8);
    live.dot(rx, ry, (big ? look.big : 5) * (1 - u * 0.7), u < 0.3 ? 0xfff4b0 : u < 0.6 ? 0xffa23d : 0xd8432f);
  }
}

function embers(live: LiveLayer, time: number, width: number, scroll: number, count: number): void {
  live.drift(time, { width, slide: scroll * 0.25 }, count, 24, -78, 5, (x, y, near, i) => {
    if (i % 3 === 0) live.glow(x, y, 13 * near, 0xff8228, 0.6);
    live.dot(x, y, 1.2 + near * 2.6, i % 4 ? 0xffab42 : 0xfff2b0);
  });
}

/** Lightning in the ash cloud now and then: never more than one flash in 0.7 s, and never the whole sky. */
function lightning(live: LiveLayer, time: number, crater: number): void {
  const turn = time * 1.4;
  const z = hash(floor(turn));
  const flash = z > 0.8 && hash(floor(turn) - 1) <= 0.8 ? max(0, 1 - (turn % 1) * 4) : 0;
  if (!flash) return;
  const x = crater - 112 + z * 240;
  live.glow(x, 80, 330, 0xe1beff, 0.6 * flash);
  live.line([[x, 0], [x - 24, 44], [x + 14, 62], [x - 18, 124], [x + 6, 138], [x - 12, 186]], 0xfff0ff, 5, flash);
}

export const dinoVolcano: LivingScene = (set) => {
  set.sky('#1b0922', '#6b1a35', '#f0532c');
  const light = set.live();
  set.layer(0.02, (g) => {
    ridge(g, { y: 560, h: 250, w: 170, seed: 5, top: '#5c2440', bottom: '#a13c3c', sharp: true });
    haze(g, 560, 120, '255,110,60', 0.5);
  });
  const ash = [8, 12].map((seed) => set.keep(cloud(seed, '#8f4650', '#5a2a40', '#2f1428')));
  const plume = set.live();
  const cone = new Sprite(set.keep(paint(720, 834, (g) => {
    g.translate(-312, 0);
    poly(g, [[330, 720], [480, 500], [590, 236], [610, 200], [735, 200], [758, 240], [860, 490], [1010, 720]], fade(g, 200, 700, '#4d1f33', '#250e22'));
    const r = rng(4);
    for (let i = 0; i < 120; i++) {
      const u = r();
      const y = 226 + u * 440;
      const x = 672 + (r() - 0.5) * (130 + u * 560);
      line(g, [[x, y], [x + (x - 672) * 0.12, y + 30 + r() * 40]], r() < 0.5 ? 'rgba(255,140,90,.11)' : 'rgba(0,0,0,.2)', 4 + r() * 9);
    }
  })));
  cone.scale.set(0.8);
  set.back.addChild(cone);
  const fire = set.live();
  set.layer(0.2, (g) => ridge(g, { y: 640, h: 130, w: 100, seed: 17, top: '#4a1c34', bottom: '#2a0f20', sharp: true, rim: 'rgba(255,120,70,.45)' }));
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    // So far off that it's in sight from the first flag to the last.
    const crater = width * 0.74 - scroll * 0.0085;
    const flicker = 0.75 + 0.25 * sin(t * 1.7) + 0.1 * sin(t * 5.1);
    light.begin().glow(crater, 200, 560, 0xff8232, 0.8 * flicker);
    plume.begin();
    lightning(plume, t, crater);
    for (let i = 0; i < 12; i++) {
      const u = (t * 0.04 + i / 12) % 1;
      const size = 0.6 + u * 2;
      plume.stamp(ash[i % 2]!, crater + sin(i * 2.3) * 40 + (i % 2 ? 1 : -1) * u * 240, 190 - u * 190, 260 * size, 150 * size, min(1, u * 7) * (1 - u * 0.6));
    }
    cone.x = crater - 360;
    fire.begin().root.x = crater - 672;
    fire.oval(672, 202, 62, 11, 0xffb43d);
    VOLCANO_STREAMS.forEach((stream, i) => {
      fire.line(stream, 0xff501e, 40, 0.32 * flicker);
      fire.line(stream, 0xe8481f, 19);
      fire.line(stream, 0xff8a2f, 10);
      fire.flow(stream, 0xffe98a, 5, 30, 40, t * 44 + i * 25);
    });
    thrownRocks(fire, t, 672, 196, { count: 54, every: 0.33, push: 200, more: 300, fall: 420, big: 10 });
    fire.birds(672 + 500 - ((t * 30) % (width + 500)), 300, t, 3, -1, 0x1a0815, 1.7);
    front.begin();
    embers(front, t, width, scroll, 80);
    front.drift(t, { width, slide: scroll * 0.25 }, 40, -22, 34, 8, (x, y, near) => front.dot(x, y, near * 2.6, 0xbeaab4, 0.42));
    front.vignette(width, 0x14000f, 0.55);
  };
};

export const arena: LivingScene = (set) => {
  set.sky('#1d0f35', '#6b2450', '#f0653f');
  const light = set.live();
  set.layer(0.05, (g) => {
    ridge(g, { y: 520, h: 300, w: 170, seed: 6, top: '#5a2f63', bottom: '#8f3d55', sharp: true });
    haze(g, 540, 120, '255,120,80', 0.45);
  });
  const ash = set.keep(cloud(8, '#8a4a58', '#5c2d48', '#371a36'));
  const plume = set.live();
  const cone = new Sprite(set.keep(paint(760, 834, (g) => {
    g.translate(-110, 0);
    poly(g, [[120, 660], [300, 470], [420, 262], [452, 250], [500, 250], [530, 266], [650, 470], [860, 660]], fade(g, 250, 640, '#4a2038', '#2a1230'));
    const r = rng(4);
    for (let i = 0; i < 90; i++) {
      const u = r();
      const y = 280 + u * 350;
      const x = 476 + (r() - 0.5) * (90 + u * 620);
      line(g, [[x, y], [x + (x - 476) * 0.1, y + 30 + r() * 30]], r() < 0.5 ? 'rgba(255,140,90,.10)' : 'rgba(0,0,0,.16)', 4 + r() * 8);
    }
  })));
  cone.scale.set(0.8);
  set.back.addChild(cone);
  const fire = set.live();
  set.layer(0.25, (g) => ridge(g, { y: 650, h: 150, w: 120, seed: 21, top: '#3b1a38', bottom: '#1f0d22', sharp: true, rim: 'rgba(255,130,80,.4)' }));
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const crater = width * 0.4 - scroll * 0.05;
    const flicker = 0.75 + 0.25 * sin(t * 1.6);
    light.begin().glow(crater, 250, 470, 0xff8c3c, 0.75 * flicker);
    light.drift(t, { width, slide: 0 }, 60, 0, 0, 7, (x, y, near) => light.dot(x, y * 0.45, near * 1.6, 0xffe6d2, 0.25 + 0.4 * Math.abs(sin(t + x))));
    plume.begin();
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.045 + i / 9) % 1;
      const size = 0.45 + u * 1.5;
      plume.stamp(ash, crater + sin(i * 2) * 26 + u * 260, 236 - u * 250, 260 * size, 150 * size, min(1, u * 6) * (1 - u));
    }
    cone.x = crater - 366;
    fire.begin().root.x = crater - 476;
    ARENA_STREAMS.forEach((stream, i) => {
      fire.line(stream, 0xff5a28, 26, 0.35 + 0.2 * flicker);
      fire.line(stream, 0xff7a2f, 12);
      fire.flow(stream, 0xffe27a, 5, 26, 34, t * 34 + i * 20);
    });
    thrownRocks(fire, t, 476, 250, { count: 34, every: 0.38, push: 190, more: 190, fall: 330, big: 6 });
    front.begin();
    embers(front, t, width, scroll, 60);
    front.vignette(width, 0x14051e, 0.5);
  };
};
