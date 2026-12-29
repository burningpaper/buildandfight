/**
 * The paint box: the design's own drawing helpers, painting onto a canvas
 * once, as a level opens. The results become textures that the graphics chip
 * slides about.
 *
 * Everything is in artboard px (the artboard is 834 tall). A layer of scenery
 * is TILE wide and repeats, so whatever is painted near one end is painted
 * again past the other (`everywhere`).
 */
import { CanvasSource, Texture } from 'pixi.js';
import { TAU, rng, rolling } from './noise.ts';

export type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];

export const ARTBOARD_HEIGHT = 834;
/** How wide a layer of scenery is before it repeats. A multiple of 30, for the snow line's teeth. */
export const TILE = 1680;
/** Texture px for each artboard px, as in the design. */
export const PAINT_SCALE = 1.25;

/** Paints a texture `width` by `height` artboard px. */
export function paint(width: number, height: number, draw: (g: Ctx) => void, { repeat = false, scale = PAINT_SCALE } = {}): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('this browser gave no canvas to paint scenery on');
  g.scale(canvas.width / width, canvas.height / height);
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  return new Texture({ source: new CanvasSource({ resource: canvas, addressMode: repeat ? 'repeat' : 'clamp-to-edge' }) });
}

/** Paints the same thing one tile to the left, here, and one to the right, so it runs over the join. */
export function everywhere(g: Ctx, draw: () => void, period = TILE): void {
  for (const dx of [-period, 0, period]) {
    g.save();
    g.translate(dx, 0);
    draw();
    g.restore();
  }
}

export function fade(g: Ctx, y0: number, y1: number, ...stops: string[]): CanvasGradient {
  const gradient = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((stop, i) => gradient.addColorStop(i / (stops.length - 1), stop));
  return gradient;
}

export function dot(g: Ctx, x: number, y: number, r: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  g.fill();
}

export function oval(g: Ctx, x: number, y: number, a: number, b: number, fill: string, turn = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, a, b, turn, 0, TAU);
  g.fill();
}

const trace = (g: Ctx, points: readonly Point[]) => {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
};

export function line(g: Ctx, points: readonly Point[], colour: string, width: number): void {
  g.strokeStyle = colour;
  g.lineWidth = width;
  trace(g, points);
  g.stroke();
}

export function poly(g: Ctx, points: readonly Point[], fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  trace(g, points);
  g.closePath();
  g.fill();
}

/** A soft round glow. */
export function glow(g: Ctx, x: number, y: number, r: number, rgb: string, alpha: number): void {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
  gradient.addColorStop(0.4, `rgba(${rgb},${alpha * 0.4})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gradient;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/** A band of mist across a whole layer, thickest at y. */
export function haze(g: Ctx, y: number, h: number, rgb: string, alpha: number): void {
  g.fillStyle = fade(g, y - h, y + h, `rgba(${rgb},0)`, `rgba(${rgb},${alpha})`, `rgba(${rgb},0)`);
  g.fillRect(0, y - h, TILE, 2 * h);
}

export interface RidgeShape {
  /** The foot of the range, how far it rises, and how wide its biggest peaks are. */
  y: number;
  h: number;
  w: number;
  seed: number;
  /** Mountains, not hills. */
  sharp?: boolean;
}

export interface RidgeLook extends RidgeShape {
  /** Its colours at the top and the bottom. */
  top: string;
  bottom: string;
  /** Light and dark patches on a hill. */
  patches?: number;
  /** Snow above `snowLine`. */
  snow?: string;
  snowLine?: number;
  /** Light along the skyline. */
  rim?: string;
}

/** The height of a range's skyline at x. It repeats every TILE. */
export function skyline({ y, h, w, seed, sharp }: RidgeShape): (x: number) => number {
  return (x) => {
    const n = rolling(x, w, seed, TILE);
    return y - (sharp ? 1 - Math.abs(n * 2 - 1) : n) * h;
  };
}

/** A range of hills or mountains, with light, texture and perhaps a snow line. */
export function ridge(g: Ctx, look: RidgeLook): (x: number) => number {
  const f = skyline(look);
  const { y, h, seed } = look;
  const points: Point[] = [];
  for (let x = 0; x <= TILE; x += 4) points.push([x, f(x)]);
  const shape = new Path2D();
  shape.moveTo(0, ARTBOARD_HEIGHT);
  for (const [px, py] of points) shape.lineTo(px, py);
  shape.lineTo(TILE, ARTBOARD_HEIGHT);
  shape.closePath();
  g.save();
  g.fillStyle = fade(g, y - h * 0.9, y + 130, look.top, look.bottom);
  g.fill(shape);
  g.clip(shape);
  if (!look.sharp) everywhere(g, () => paintPatches(g, look, f));
  if (look.snow) paintSnow(g, look);
  if (look.sharp) everywhere(g, () => paintRockFaces(g, look, f, points, rng(seed * 91 + 7)));
  if (look.rim) line(g, points.map(([px, py]) => [px, py + 2] as Point), look.rim, 4);
  g.restore();
  return f;
}

function paintPatches(g: Ctx, { seed, h, patches = 160 }: RidgeLook, f: (x: number) => number): void {
  const r = rng(seed * 91 + 7);
  for (let i = 0; i < patches; i++) {
    const x = r() * TILE;
    const y = f(x) + 8 + r() * r() * h;
    const long = 18 + r() * 44;
    oval(g, x, y, long, long * 0.16, r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,40,.05)', -0.1);
  }
}

function paintSnow(g: Ctx, { y, h, snow, snowLine = y - h * 0.5 }: RidgeLook): void {
  g.fillStyle = snow!;
  g.beginPath();
  g.moveTo(0, 0);
  for (let x = 0; x <= TILE; x += 5) g.lineTo(x, snowLine + (rolling(x, 26, 9, TILE) - 0.5) * 74 + (Math.floor(x / 15) % 2 ? 9 : 0));
  g.lineTo(TILE, 0);
  g.fill();
}

/** The shaded side of every peak, with a jagged edge, and a few streaks of light beside it. */
function paintRockFaces(g: Ctx, { y }: RidgeLook, f: (x: number) => number, points: readonly Point[], r: () => number): void {
  for (let i = 8; i < points.length - 8; i++) {
    const [x, top] = points[i]!;
    if (points.slice(i - 8, i + 9).some(([, other]) => other < top)) continue;
    let j = i;
    while (j < points.length - 1 && points[j + 1]![1] >= points[j]![1] - 1.5 && j - i < 60) j++;
    const deep = y + 160 - top;
    const jagged: Point[] = [];
    for (let k = 1; k <= 9; k++) jagged.push([x + (k % 2 ? 15 : -9) * (0.5 + r()) + k * deep * 0.012, top + (deep * k) / 9]);
    poly(g, [...points.slice(i, j + 1), [points[j]![0] + 20, y + 160], ...jagged.reverse()], 'rgba(20,25,80,.17)');
    for (let k = 0; k < 4; k++) {
      const a = x - 14 - r() * 60;
      const b = f(a) + 14 + r() * 50;
      line(g, [[a, b], [a - 7 - r() * 8, b + 26 + r() * 44]], 'rgba(255,255,255,.13)', 5 + r() * 6);
    }
  }
}

/** A fluffy cloud, flat underneath, 260 by 150. */
export function cloud(seed: number, lit = '#ffffff', middle = '#dfe9fb', low = '#b4c6e8'): Texture {
  const r = rng(seed);
  const lumps = Array.from({ length: 15 }, (_, i): [number, number, number] => {
    const u = i / 14;
    const e = Math.sin(u * Math.PI);
    return [24 + u * 212, 98 - e * 34 * r() - e * 10, 13 + e * 30 * (0.55 + r() * 0.6)];
  });
  return paint(260, 150, (g) => {
    for (const [x, y, q] of lumps) dot(g, x, y + 9, q, low);
    for (const [x, y, q] of lumps) dot(g, x - 1, y + 1, q * 0.95, middle);
    for (const [x, y, q] of lumps) dot(g, x - q * 0.16, y - q * 0.2, q * 0.72, lit);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = fade(g, 104, 136, 'rgba(0,0,0,0)', 'rgba(0,0,0,1)');
    g.fillRect(0, 104, 260, 46);
  });
}

/** A round leafy tree, 220 by 280, standing on its bottom edge. */
export function leafyTree(seed: number, dark: string, middle: string, lit: string, trunk: string): Texture {
  const r = rng(seed);
  return paint(220, 280, (g) => {
    g.fillStyle = fade(g, 130, 280, trunk, '#3b2418');
    g.beginPath();
    g.moveTo(98, 280);
    g.quadraticCurveTo(106, 210, 102, 130);
    g.lineTo(120, 130);
    g.quadraticCurveTo(116, 210, 126, 280);
    g.fill();
    line(g, [[110, 190], [76, 142]], trunk, 8);
    line(g, [[112, 176], [148, 128]], trunk, 7);
    const leaves = Array.from({ length: 34 }, (): [number, number, number] => {
      const a = r() * TAU;
      const d = Math.sqrt(r());
      return [110 + Math.cos(a) * d * 72, 92 + Math.sin(a) * d * 58, 17 + r() * 19];
    }).sort((p, q) => q[1] - p[1]);
    for (const [x, y, q] of leaves) dot(g, x + 3, y + 7, q + 3, dark);
    for (const [x, y, q] of leaves) dot(g, x, y, q, middle);
    for (const [x, y, q] of leaves) if (x + y < 215) dot(g, x - q * 0.25, y - q * 0.3, q * 0.55, lit);
    for (let i = 0; i < 60; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r());
      oval(g, 110 + Math.cos(a) * d * 84, 90 + Math.sin(a) * d * 68, 5, 2.6, r() < 0.5 ? lit : dark, r() * 3);
    }
  });
}

/** A pine tree standing at (x, y), `h` tall, with snow on it if given a colour for it. */
export function pine(g: Ctx, x: number, y: number, h: number, light: string, dark: string, snow?: string): void {
  g.fillStyle = '#4b3022';
  g.fillRect(x - h * 0.025, y - h * 0.14, h * 0.05, h * 0.15);
  for (let i = 0; i < 6; i++) {
    const v = i / 6;
    const at = y - h * (0.1 + v * 0.7);
    const w = h * 0.26 * (1 - v * 0.78);
    const tall = h * 0.3 * (1 - v * 0.3);
    poly(g, [[x, at - tall], [x + w, at], [x + w * 0.5, at - 3], [x + w * 0.2, at + 5], [x - w * 0.25, at - 2], [x - w * 0.6, at + 4], [x - w, at]], light);
    poly(g, [[x, at - tall], [x - w * 0.1, at], [x - w * 0.6, at + 4], [x - w, at]], dark);
    if (snow) poly(g, [[x, at - tall], [x + w * 0.5, at - tall * 0.42], [x + w * 0.22, at - tall * 0.36], [x, at - tall * 0.5], [x - w * 0.3, at - tall * 0.34], [x - w * 0.56, at - tall * 0.38]], snow);
  }
}
