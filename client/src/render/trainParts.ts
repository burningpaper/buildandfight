/**
 * Train Yard's rolling stock, painted once: the red and green engines, flat
 * wagons, containers, wheels and the sheds the trains come out of. Shapes and
 * colours are the design's (LevelTrains).
 *
 * Artboard px, 67 to the metre. Every picture says where in it the point is
 * that the sim calls the wagon's middle, level with its top.
 */
import type { Texture } from 'pixi.js';
import { TRAIN } from '../../../shared/level/sections/trains.ts';
import { PX_PER_M as PX } from './ground/textures.ts';
import { dot, fade, line, paint, poly, type Ctx } from './living/paint.ts';

/** From the tops of the wagons down to the rail. */
export const RAIL_PX = TRAIN.deck * PX;
/** The design draws engines a little small next to our cars. */
const ENGINE_SCALE = 1.22;
const SHARP = 1.7;

const STEEL = ['#f4f7fc', '#aeb8ca', '#7d879c', '#4c556a'] as const;
const DARK = ['#7a859c', '#454e63', '#1d2231'] as const;
const SHADE = ['rgba(255,255,255,.42)', 'rgba(255,255,255,.05)', 'rgba(0,0,0,.06)', 'rgba(0,0,0,.45)'] as const;
const INK = '#20263a';
const LAMP = '#fff6c9';

export interface Art {
  texture: Texture;
  /** Px. */
  width: number;
  height: number;
  originX: number;
  originY: number;
}

export interface TrainArt {
  wagon: Art;
  containers: Art;
  red: Art;
  green: Art;
  wheel: Texture;
  engineWheel: Texture;
  shed: Art;
}

export const WAGON_WHEEL = { r: 22, at: [-198, -140, 140, 198] } as const;
/** Along the engine from its back end, before scaling. */
const DRIVERS = [36, 96, 170, 232, 290] as const;
const ENGINE_BACK = (-TRAIN.length.engine * PX) / 2;
export const ENGINE_WHEEL = { r: 24 * ENGINE_SCALE, at: DRIVERS.map((x) => ENGINE_BACK + x * ENGINE_SCALE) } as const;
/** Where the smoke comes out, from the engine's middle. */
export const CHIMNEY = { x: ENGINE_BACK + 277 * ENGINE_SCALE, y: RAIL_PX - 172 * ENGINE_SCALE } as const;
export const ROD = { left: ENGINE_BACK + 30 * ENGINE_SCALE, width: 265 * ENGINE_SCALE, turn: 7 } as const;
export const SHED = { width: 8.2 * PX, height: 3.35 * PX, below: 60 } as const;

function shaded(g: Ctx, x: number, y: number, w: number, h: number, r: number, colour: string): void {
  for (const fill of [colour, fade(g, y, y + h, ...SHADE)]) {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
}

function art(width: number, height: number, originX: number, originY: number, draw: (g: Ctx) => void): Art {
  const texture = paint(width, height, (g) => {
    g.translate(originX, originY);
    draw(g);
  }, { scale: SHARP });
  return { texture, width, height, originX, originY };
}

// ------------------------------------------------------------------ wagons

function wagon(): Art {
  const long = TRAIN.length.wagon * PX;
  return art(long + 24, 44, long / 2 + 20, 4, (g) => {
    g.fillStyle = INK;
    g.fillRect(-long / 2 - 18, 9, 22, 9);
    g.fillRect(-long / 2 + 20, 20, long - 40, 9);
    g.fillStyle = '#8a4a2c';
    g.fillRect(-long / 2, 0, long, 24);
    g.fillStyle = '#d58a58';
    g.fillRect(-long / 2, 0, long, 8);
    for (let x = -long / 2 + 31; x < long / 2 - 5; x += 31) line(g, [[x, 2], [x, 22]], 'rgba(95,48,25,.8)', 2);
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(-long / 2, 20, long, 4);
  });
}

const CONTAINER_COLOURS = ['#ffc928', '#e23645', '#3d8bff', '#22b389'] as const;

/** Four in a row, filling a wagon from end to end, so their tops make one flat road. */
function containers(): Art {
  const long = TRAIN.length.goodsWagon * PX;
  const tall = TRAIN.containers * PX;
  const each = long / CONTAINER_COLOURS.length;
  return art(long + 4, tall + 4, long / 2 + 2, tall + 2, (g) => {
    CONTAINER_COLOURS.forEach((colour, i) => {
      const x = -long / 2 + i * each;
      shaded(g, x + 1, -tall, each - 2, tall, 7, colour);
      for (let rib = x + 16; rib < x + each - 8; rib += 15) line(g, [[rib, -tall + 14], [rib, -10]], 'rgba(0,0,0,.22)', 3);
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(x + 6, -tall + 2, each - 12, 5);
    });
  });
}

// ------------------------------------------------------------------ engines

/** In the design's own units: the rail at 0, the back of the cab at 0. */
function engine(g: Ctx, colour: string): void {
  const beam = g.createLinearGradient(312, 0, 505, 0);
  beam.addColorStop(0, 'rgba(255,246,201,.5)');
  beam.addColorStop(1, 'rgba(255,246,201,0)');
  poly(g, [[312, -92], [505, -148], [505, -14], [312, -72]], beam);
  poly(g, [[310, -44], [346, -10], [300, -10]], fade(g, -44, -10, ...STEEL));
  poly(g, [[262, -118], [254, -166], [300, -166], [292, -118]], fade(g, -168, -118, ...DARK));
  g.fillStyle = INK;
  g.fillRect(250, -170, 54, 8);
  g.fillStyle = fade(g, -148, -118, '#ffe07a', '#d69a14');
  g.beginPath();
  g.moveTo(192, -118);
  g.lineTo(192, -134);
  g.quadraticCurveTo(202, -150, 212, -134);
  g.lineTo(212, -118);
  g.fill();
  shaded(g, 116, -120, 194, 80, 14, colour);
  for (const x of [160, 240]) {
    g.fillStyle = fade(g, -122, -38, '#ffe07a', '#ffc928', '#a87410');
    g.fillRect(x, -121, 12, 82);
  }
  shaded(g, 0, -150, 120, 110, 10, colour);
  shaded(g, 20, -132, 80, 44, 6, '#8fd0ee');
  g.fillStyle = INK;
  g.beginPath();
  g.roundRect(-12, -164, 144, 18, 6);
  g.fill();
  g.fillStyle = '#4a5368';
  g.fillRect(-6, -163, 132, 6);
  for (let x = 130; x < 300; x += 26) dot(g, x, -50, 3, INK);
  g.fillStyle = INK;
  g.fillRect(0, -44, 312, 20);
  dot(g, 306, -82, 16, LAMP);
  dot(g, 306, -82, 10, '#ffffff');
}

function engineArt(colour: string): Art {
  const long = TRAIN.length.engine * PX;
  const back = -ENGINE_BACK + 18;
  const up = 176 * ENGINE_SCALE - RAIL_PX;
  return art(long + 200, up + RAIL_PX + 4, back, up, (g) => {
    g.save();
    g.translate(ENGINE_BACK, RAIL_PX);
    g.scale(ENGINE_SCALE, ENGINE_SCALE);
    engine(g, colour);
    g.restore();
    // The footplate, level with the wagons: this is what you drive along.
    g.fillStyle = '#333c55';
    g.fillRect(-long / 2, 0, long, 13);
    g.fillStyle = '#ffd68a';
    g.fillRect(-long / 2, 0, long, 4);
  });
}

// ------------------------------------------------------------------ wheels

function wheel(r: number, inside: (g: Ctx) => void): Texture {
  return paint(r * 2 + 4, r * 2 + 4, (g) => {
    g.translate(r + 2, r + 2);
    dot(g, 0, 0, r, '#2c3347');
    dot(g, 0, 0, r - 3, '#4a5368');
    inside(g);
  }, { scale: SHARP });
}

const wagonWheel = () => wheel(WAGON_WHEEL.r, (g) => {
  dot(g, 0, 0, 12, '#dfe5ef');
  dot(g, 0, 0, 10, '#aeb8ca');
  line(g, [[-14, -8], [14, 8]], '#7d879c', 5);
});

const engineWheel = () => wheel(ENGINE_WHEEL.r, (g) => {
  const r = ENGINE_WHEEL.r * 0.78;
  dot(g, 0, 0, r, '#d8303f');
  for (let i = 0; i < 6; i++) line(g, [[0, 0], [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r]], '#ffd0c8', 4);
  dot(g, 0, 0, 8, '#aeb8ca');
});

// ------------------------------------------------------------------ sheds

/** Trains come out of a brick engine shed, and go into one, so nobody sees one appear out of the platform. */
function shed(): Art {
  const { width, height, below } = SHED;
  return art(width + 40, height + 34 + below, width / 2 + 20, height + 32, (g) => {
    const left = -width / 2;
    g.fillStyle = fade(g, -height, 0, '#a8574a', '#7f3f3b');
    g.fillRect(left, -height, width, height + below);
    for (let y = -height + 14; y < below; y += 14) line(g, [[left, y], [left + width, y]], 'rgba(70,25,28,.22)', 2);
    for (const x of [left, left + width - 22]) {
      g.fillStyle = '#8d4640';
      g.fillRect(x, -height, 22, height + below);
      g.fillStyle = 'rgba(255,214,150,.25)';
      g.fillRect(x, -height, 4, height + below);
    }
    for (let i = 0; i < 3; i++) arch(g, left + width * (0.22 + i * 0.28), -38);
    g.fillStyle = INK;
    g.beginPath();
    g.roundRect(left - 16, -height - 16, width + 32, 22, 6);
    g.fill();
    poly(g, [[left + 20, -height - 14], [left + 60, -height - 31], [left + width - 60, -height - 31], [left + width - 20, -height - 14]], '#3a4259');
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(left - 12, -height - 15, width + 24, 4);
  });
}

/** A tall round-topped window with the lights on. */
function arch(g: Ctx, x: number, foot: number): void {
  const [half, tall] = [30, 92];
  for (const [pad, fill] of [[6, '#5c2b2e'], [0, '#ffcf7a']] as const) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x - half - pad, foot + pad);
    g.lineTo(x - half - pad, foot - tall);
    g.arc(x, foot - tall, half + pad, Math.PI, 0);
    g.lineTo(x + half + pad, foot + pad);
    g.fill();
  }
  line(g, [[x, foot], [x, foot - tall - half]], '#5c2b2e', 5);
  line(g, [[x - half, foot - tall / 2], [x + half, foot - tall / 2]], '#5c2b2e', 5);
}

export function paintTrains(): TrainArt {
  return { wagon: wagon(), containers: containers(), red: engineArt('#d8433f'), green: engineArt('#2c8f7b'), wheel: wagonWheel(), engineWheel: engineWheel(), shed: shed() };
}

export function destroyTrains({ wheel: a, engineWheel: b, ...arts }: TrainArt): void {
  for (const texture of [a, b, ...Object.values(arts).map((one) => one.texture)]) texture.destroy(true);
}
