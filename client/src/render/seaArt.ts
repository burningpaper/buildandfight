/**
 * What stands still in Deep Sea, from the design's LevelSea artboard: the
 * sunken ship, coral, seaweed, the little cones the bubbles come out of, and
 * the jellyfish's two halves. SeaView puts them in place and moves them.
 *
 * Artboard px, y down, each standing on (or hanging from) its own 0, 0. Every
 * weed of one colour shares one drawing, so a whole garden costs very little.
 */
import { GraphicsContext } from 'pixi.js';
import type { LevelJelly, LevelPlant } from '../../../shared/level/types.ts';

/** The artboard's pixels per metre. */
export const PX_PER_M = 67;

const WEED = { dark: '#1a7f56', light: '#3fcf8a' } as const;
const CORAL = { green: '#3fcf8a', pink: '#ff6b8a', orange: '#ff9d4d', purple: '#d17bff' } as const;
export const JELLY_COLOURS: Record<LevelJelly['colour'], string> = { pink: '#ff9be0', pale: '#ffd1f2', purple: '#c9a6ff' };

export function weed(): GraphicsContext {
  const g = new GraphicsContext();
  const frond = (x: number, height: number, width: number, paint: string) => {
    const h = height / 4;
    g.moveTo(x, 6)
      .quadraticCurveTo(x - 24, -h * 0.5, x - 6, -h)
      .quadraticCurveTo(x + 22, -h * 1.6, x + 6, -h * 2)
      .quadraticCurveTo(x - 22, -h * 2.7, x - 4, -h * 3)
      .quadraticCurveTo(x + 14, -h * 3.5, x + 2, -h * 4)
      .stroke({ color: paint, width, cap: 'round', join: 'round' });
  };
  frond(0, 150, 13, WEED.dark);
  frond(26, 98, 11, WEED.light);
  return g;
}

export function coral(colour: LevelPlant['colour']): GraphicsContext {
  const g = new GraphicsContext();
  const branches = (dx: number, dy: number) => {
    g.moveTo(dx, 6 + dy).lineTo(dx, -90 + dy);
    g.moveTo(dx, -40 + dy).lineTo(dx - 36, -74 + dy).lineTo(dx - 36, -104 + dy);
    g.moveTo(dx, -56 + dy).lineTo(dx + 34, -86 + dy).lineTo(dx + 34, -118 + dy);
    g.moveTo(dx - 36, -78 + dy).lineTo(dx - 58, -92 + dy);
  };
  branches(0, 0);
  g.stroke({ color: CORAL[colour], width: 17, cap: 'round', join: 'round' });
  branches(-4, -2);
  return g.stroke({ color: '#ffffff', alpha: 0.28, width: 4, cap: 'round', join: 'round' });
}

/** How tall a vent is, artboard px: low enough that it's plainly something to drive past. */
export const VENT_HEIGHT = 64;

export function vent(): GraphicsContext {
  return new GraphicsContext()
    .moveTo(-46, 6).quadraticCurveTo(-30, -20, -18, -VENT_HEIGHT).lineTo(18, -VENT_HEIGHT).quadraticCurveTo(30, -20, 46, 6).closePath().fill('#5b4a52')
    .moveTo(8, -VENT_HEIGHT).lineTo(18, -VENT_HEIGHT).quadraticCurveTo(30, -20, 46, 6).lineTo(16, 6).closePath().fill({ color: '#2f2430', alpha: 0.4 })
    .ellipse(0, -VENT_HEIGHT, 18, 6).fill('#ff9d4d')
    .ellipse(0, -VENT_HEIGHT, 11, 3.2).fill('#8a3a2a');
}

export function jellyBell(colour: string): GraphicsContext {
  return new GraphicsContext()
    .moveTo(-44, 0).quadraticCurveTo(-44, -56, 0, -56).quadraticCurveTo(44, -56, 44, 0)
    .quadraticCurveTo(30, -12, 22, 0).quadraticCurveTo(10, -12, 0, 0).quadraticCurveTo(-10, -12, -22, 0).quadraticCurveTo(-30, -12, -44, 0)
    .closePath().fill(colour)
    .ellipse(-15, -36, 13, 7).fill({ color: '#ffffff', alpha: 0.5 })
    .circle(-13, -20, 4).circle(13, -20, 4).fill('#4a2a6a')
    .moveTo(-6, -13).quadraticCurveTo(0, -8, 6, -13).stroke({ color: '#4a2a6a', width: 2.5, cap: 'round' });
}

export function jellyTentacles(colour: string): GraphicsContext {
  const g = new GraphicsContext();
  for (const [x, long] of [[-28, 84], [-10, 98], [10, 92], [28, 80]] as const) {
    g.moveTo(x, -4).quadraticCurveTo(x - 13, long * 0.28, x, long * 0.5).quadraticCurveTo(x + 13, long * 0.75, x, long);
  }
  return g.stroke({ color: colour, width: 5, alpha: 0.85, cap: 'round' });
}

const TIMBER = '#4c6a70';
const PLANK = '#233f49';
const MAST = '#54433a';
const SAIL = '#a9c4bd';

/**
 * The sunken ship, `length` px long with its deck at y 0 and its keel in the
 * sand `depth` px below. The cabin with the chest in its doorway is at
 * `cabinX`, from the ship's middle.
 *
 * Only the deck is somewhere to drive, so only the deck is bright and has an
 * edge. The hull is dull and dim: it's behind the road that runs past it.
 */
export function sunkenShip(length: number, depth: number, cabinX: number): GraphicsContext {
  const g = new GraphicsContext();
  const left = -length / 2;
  const right = length / 2;
  mast(g, left + 0.16 * length, 330);
  mast(g, right - 0.12 * length, 400);
  drawHull(g, left, right, depth);
  drawCabin(g, cabinX);
  drawDeck(g, left, right);
  return g;
}

function mast(g: GraphicsContext, x: number, height: number): void {
  const lean = -height * 0.13;
  g.moveTo(x, 0).lineTo(x + lean, -height).stroke({ color: MAST, width: 17, cap: 'round' });
  // A torn sail: whole along the mast, ragged at its lower edge.
  const top = -height * 0.94;
  const foot = -height * 0.3;
  g.moveTo(x + lean * 0.94 + 10, top)
    .quadraticCurveTo(x + 118, top + 40, x + 122, foot - 26)
    .lineTo(x + 100, foot - 34).lineTo(x + 86, foot - 2).lineTo(x + 66, foot - 22).lineTo(x + 46, foot + 14).lineTo(x + 30, foot - 6)
    .lineTo(x + lean * 0.3 + 12, foot + 6)
    .closePath().fill({ color: SAIL, alpha: 0.85 });
}

function drawHull(g: GraphicsContext, left: number, right: number, depth: number): void {
  const keel = depth + 20;
  const outline = [left, 0, left + 46, depth * 0.5, left + 170, keel, right - 210, keel, right - 60, depth * 0.45, right, 0];
  g.poly(outline).fill(TIMBER);
  for (let i = 0; i < 5; i++) {
    const y = depth * (0.16 + i * 0.17);
    const inset = 40 + i * 32;
    g.moveTo(left + inset, y).lineTo(right - inset - 10, y);
  }
  g.stroke({ color: PLANK, width: 4, alpha: 0.7 });
  // Darker towards the keel, from where each end begins to slant in, so it sinks away behind the road.
  for (const [down, alpha] of [[0, 0.2], [0.3, 0.2], [0.6, 0.24]] as const) {
    const along = (from: number, to: number) => from + (to - from) * down;
    g.poly([along(left + 46, left + 170), along(depth * 0.5, keel), left + 170, keel, right - 210, keel, along(right - 60, right - 210), along(depth * 0.45, keel)]).fill({ color: '#0b2f4d', alpha });
  }
  // The hole that sank it.
  const hole = left + (right - left) * 0.3;
  g.poly([hole - 90, 190, hole - 40, 160, hole - 10, 182, hole + 44, 150, hole + 96, 196, hole + 70, 236, hole + 92, 280, hole + 20, 268, hole - 30, 296, hole - 56, 250, hole - 104, 240]).fill('#0b2f4d');
  g.moveTo(hole - 36, 172).lineTo(hole - 30, 288).moveTo(hole + 36, 160).lineTo(hole + 30, 266).stroke({ color: PLANK, width: 9 });
  for (let x = left + 0.44 * (right - left); x < right - 150; x += 120) {
    g.circle(x, 118, 21).fill('#2e4c55').circle(x, 118, 15).fill('#ffe27a').circle(x - 5, 113, 5).fill('#fff6cf');
  }
}

/** Its windows are still lit, and its doorway is dark behind the chest. */
function drawCabin(g: GraphicsContext, x: number): void {
  g.poly([x - 170, 0, x - 158, -172, x + 158, -172, x + 170, 0]).fill('#5b7a80');
  g.roundRect(x - 184, -192, 368, 26, 6).fill('#3b545c');
  g.moveTo(x - 160, -120).lineTo(x + 160, -120).moveTo(x - 164, -62).lineTo(x + 164, -62).stroke({ color: PLANK, width: 4, alpha: 0.6 });
  g.moveTo(x - 72, 0).lineTo(x - 72, -84).quadraticCurveTo(x - 72, -144, x, -144).quadraticCurveTo(x + 72, -144, x + 72, -84).lineTo(x + 72, 0).closePath().fill('#0b2f4d');
  for (const side of [-1, 1]) g.circle(x + side * 116, -92, 23).fill('#2e4c55').circle(x + side * 116, -92, 16).fill('#ffe27a').circle(x + side * 116 - 5, -97, 5).fill('#fff6cf');
}

function drawDeck(g: GraphicsContext, left: number, right: number): void {
  g.roundRect(left - 6, 0, right - left + 12, 34, 5).fill('#8a6a4c');
  g.rect(left - 6, 0, right - left + 12, 9).fill('#d8b483');
  for (let x = left + 64; x < right; x += 76) g.moveTo(x, 10).lineTo(x, 33);
  g.stroke({ color: '#5a4232', width: 3 });
  // Moss, hanging off the edge.
  for (let x = left + 30; x < right - 30; x += 150) g.ellipse(x, 33, 34, 7).ellipse(x + 10, 42, 9, 13);
  g.fill('#3f9d74');
}
