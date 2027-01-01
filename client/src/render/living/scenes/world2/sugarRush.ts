/**
 * Sugar Rush: scoops of ice cream as big as hills, gumdrops, and lollipops
 * that sway and turn, under a pink sky full of candyfloss clouds. Sprinkles
 * fall in front of it all.
 */
import type { Texture } from 'pixi.js';
import type { LiveLayer } from '../../live.ts';
import { TAU, rng } from '../../noise.ts';
import { ARTBOARD_HEIGHT, TILE, cloud, dot, everywhere, fade, haze, line, oval, paint, type Ctx } from '../../paint.ts';
import { passing, type LivingScene } from '../../scene.ts';
import { cloudsAdrift, glint, type CloudPlace } from '../shared.ts';

const { sin, cos, sqrt, max, floor } = Math;
const PACE = { clouds: 0.04, scoops: 0.1, gumdrops: 0.25, lollipops: 0.4 } as const;

const SPRINKLES = ['#ff5fa2', '#ffd84d', '#5fd0ff', '#8fe06a', '#b48cff', '#ffffff'] as const;
const SPRINKLE_TINTS = [0xff5fa2, 0xffd84d, 0x5fd0ff, 0x8fe06a, 0xb48cff, 0xffffff] as const;

interface Scoop {
  x: number;
  y: number;
  r: number;
  colour: string;
  shade: string;
  lit: string;
  /** The smaller scoop on top. */
  topping: string;
}

const SCOOPS: readonly Scoop[] = [
  { x: 120, y: 520, r: 150, colour: '#ffc4de', shade: '#f58fbd', lit: '#ffe6f2', topping: '#ffe6f2' },
  { x: 470, y: 540, r: 130, colour: '#fff0c4', shade: '#f0cf86', lit: '#fffbe6', topping: '#ffb0cf' },
  { x: 810, y: 520, r: 165, colour: '#c9f2e2', shade: '#86d3b8', lit: '#effff8', topping: '#fff0c4' },
  { x: 1180, y: 530, r: 150, colour: '#dccbff', shade: '#ab92ec', lit: '#f3ecff', topping: '#ffc4de' },
  { x: 1500, y: 545, r: 125, colour: '#ffd9c0', shade: '#f0a680', lit: '#fff1e6', topping: '#c9f2e2' },
];
const GUMDROPS = [['#ff7ab8', '#d84a92'], ['#7fdc6a', '#3fa94c'], ['#ffb03a', '#e07a1f'], ['#6cc8ff', '#3b8fdc'], ['#c08cff', '#8a55d8']] as const;
const GUMDROP_COUNT = 14;
const FLOOR_Y = 645;

/** Where each lollipop stands along two tiles, how high its middle is, its size, and which it is. */
const LOLLIPOPS = [
  [80, 480, 0.8, 0], [420, 430, 1.05, 1], [900, 440, 0.95, 2], [1330, 420, 1.1, 0],
  [1740, 470, 0.85, 1], [2120, 425, 1.05, 2], [2560, 450, 0.9, 0], [2980, 430, 1, 1],
] as const;
const LOLLIPOP_COLOURS = [['#ff4f8b', '#ffffff'], ['#36b9f0', '#fff3a8'], ['#8a5cf0', '#ffd1f0']] as const;
const STICK_FOOT = 680;

const CLOUDS: readonly CloudPlace[] = [[60, 210, 1.3, 8, 0.95], [470, 260, 0.9, 6, 0.9], [860, 190, 1.4, 10, 0.95], [1150, 300, 1, 7, 0.9]];

/** One ball of ice cream: shaded, frilled round the bottom, and covered in sprinkles. */
function scoopBall(g: Ctx, x: number, y: number, r: number, colour: string, shade: string, lit: string, seed: number): void {
  const q = rng(seed);
  dot(g, x, y, r, shade);
  dot(g, x - r * 0.05, y - r * 0.05, r * 0.94, colour);
  for (let i = 0; i < 7; i++) {
    const u = -1 + i / 3;
    dot(g, x + u * r * 0.92, y + sqrt(max(0, 1 - u * u * 0.8)) * r * 0.34, r * 0.17, colour);
  }
  dot(g, x - r * 0.34, y - r * 0.4, r * 0.32, lit);
  for (let i = 0; i < 26; i++) {
    const turn = q() * TAU;
    const out = sqrt(q()) * r * 0.84;
    sprinkle(g, x + cos(turn) * out, y + sin(turn) * out * 0.9 - r * 0.06, r * 0.12, q() * 3, SPRINKLES[floor(q() * SPRINKLES.length)]!);
  }
}

function sprinkle(g: Ctx, x: number, y: number, long: number, turn: number, colour: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = colour;
  g.fillRect(-long / 2, -long * 0.15, long, long * 0.3);
  g.restore();
}

/** Two scoops with a cherry on top. */
function iceCream(g: Ctx, { x, y, r, colour, shade, lit, topping }: Scoop, seed: number): void {
  scoopBall(g, x + r * 0.1, y - r * 0.95, r * 0.72, topping, shade, '#ffffff', seed + 30);
  scoopBall(g, x, y, r, colour, shade, lit, seed + 3);
  dot(g, x + r * 0.1, y - r * 1.72, r * 0.13, '#e2264d');
  dot(g, x + r * 0.06, y - r * 1.76, r * 0.04, '#ffffff');
  line(g, [[x + r * 0.1, y - r * 1.84], [x + r * 0.2, y - r * 2.02]], '#3d8f4a', 3);
}

/** A sugary gumdrop hill. */
function gumdrop(g: Ctx, x: number, r: number, [top, bottom]: readonly [string, string], q: () => number): void {
  g.fillStyle = fade(g, 620 - r * 1.5, 640, top, bottom);
  g.beginPath();
  g.moveTo(x - r, 660);
  g.bezierCurveTo(x - r * 0.9, 620 - r * 1.9, x + r * 0.9, 620 - r * 1.9, x + r, 660);
  g.fill();
  oval(g, x - r * 0.32, 612 - r * 0.7, r * 0.16, r * 0.34, 'rgba(255,255,255,.5)', 0.3);
  for (let i = 0; i < 46; i++) {
    const turn = q() * TAU;
    const out = q();
    dot(g, x + cos(turn) * out * r * 0.7, 630 - r * 0.5 + sin(turn) * out * r * 0.6, 1.5, 'rgba(255,255,255,.75)');
  }
}

/** The far icing the gumdrops and lollipops stand in, for where a river lets you see that low. */
function icingFloor(g: Ctx): void {
  const edge = (x: number) => FLOOR_Y + sin((x / TILE) * TAU * 7) * 7;
  g.fillStyle = fade(g, FLOOR_Y, ARTBOARD_HEIGHT, '#ffe9f4', '#ffc4de');
  g.beginPath();
  g.moveTo(0, ARTBOARD_HEIGHT);
  for (let x = 0; x <= TILE; x += 10) g.lineTo(x, edge(x));
  g.lineTo(TILE, ARTBOARD_HEIGHT);
  g.fill();
}

/** A lollipop's swirl, 130 across. */
function swirl([stripe, sugar]: readonly [string, string]): Texture {
  return paint(130, 130, (g) => {
    dot(g, 65, 65, 62, sugar);
    for (let arm = 0; arm < 4; arm++) {
      const curl = Array.from({ length: 30 }, (_, j) => {
        const u = j / 29;
        const turn = (arm * TAU) / 4 + u * 3.3;
        return [65 + cos(turn) * u * 56, 65 + sin(turn) * u * 56] as const;
      });
      line(g, curl, stripe, 12);
    }
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(65, 65, 50, 3.5, 4.6);
    g.stroke();
  });
}

function drawLollipops(sticks: LiveLayer, tops: LiveLayer, swirls: readonly Texture[], t: number, scroll: number): void {
  sticks.begin();
  tops.begin();
  LOLLIPOPS.forEach(([home, y, size, kind], i) => {
    const x = passing(home, PACE.lollipops, scroll);
    const sway = sin(t * 1.2 + i * 2 + home) * 0.05;
    const tall = STICK_FOOT - y;
    const top = [x + sin(sway) * tall, STICK_FOOT - cos(sway) * tall] as const;
    sticks.line([[x, STICK_FOOT], top], 0xe8dfe8, 13 * size);
    sticks.line([[x - 3, STICK_FOOT], [top[0] - 3, top[1]]], 0xffffff, 5 * size);
    tops.stamp(swirls[kind]!, ...top, 130 * size, 130 * size, 1, 0xffffff, t * 0.5 * (i % 2 ? -1 : 1));
  });
}

export const sugarRush: LivingScene = (set) => {
  set.sky('#7fd0ff', '#ffc2e2', '#fff0d8');
  const candyfloss = [cloud(3, '#ffffff', '#ffd9ee', '#ff9fd0'), cloud(7, '#ffffff', '#fff0c9', '#ffc98a'), cloud(11, '#ffffff', '#dff3ff', '#a4d4f7')].map((puff) => set.keep(puff));
  const swirls = LOLLIPOP_COLOURS.map((colours) => set.keep(swirl(colours)));
  const sky = set.live();
  set.layer(PACE.scoops, (g) => {
    everywhere(g, () => SCOOPS.forEach((scoop, i) => iceCream(g, scoop, i)));
    haze(g, 520, 130, '255,225,242', 0.6);
  }, { top: 180 });
  set.layer(PACE.gumdrops, (g) => {
    everywhere(g, () => {
      const q = rng(5);
      for (let i = 0; i < GUMDROP_COUNT; i++) gumdrop(g, i * (TILE / GUMDROP_COUNT) + q() * 40, 62 + q() * 46, GUMDROPS[i % GUMDROPS.length]!, q);
    });
    // Paler than the jelly, so nobody tries to land on one.
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,232,244,.42)';
    g.fillRect(0, 430, TILE, 240);
    g.globalCompositeOperation = 'source-over';
    icingFloor(g);
  }, { top: 430 });
  const sticks = set.live();
  const tops = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const sunX = width / 2;
    sky.begin().glow(sunX, 170, 430, 0xfffadc, 0.9);
    sky.beams(t, sunX, 170, 14, 760, TAU, 0xfffff0, 0.3);
    cloudsAdrift(sky, candyfloss, t, width, scroll * PACE.clouds, CLOUDS);
    drawLollipops(sticks, tops, swirls, t, scroll);

    front.begin();
    const view = { width, slide: scroll * 0.3 };
    front.drift(t, view, 44, 10, 52, 3, (x, y, near, i) => {
      const turn = t * 2 + i;
      const [dx, dy] = [cos(turn) * 7 * near, sin(turn) * 7 * near];
      front.line([[x - dx, y - dy], [x + dx, y + dy]], SPRINKLE_TINTS[i % SPRINKLE_TINTS.length]!, 4.5 * near, 0.85);
    });
    front.drift(t, view, 16, 6, -8, 7, (x, y, _near, i) => {
      const shine = max(0, sin(t * 2 + i * 2));
      glint(front, x, y, 8 * shine, 0xffffff, shine, 2);
    });
    front.vignette(width, 0xb4286e, 0.2);
  };
};
