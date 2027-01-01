/**
 * Crystal Caverns' crystals: in its backdrop, along its road, on its carts
 * and in its roof. Four colours, from the design's LevelCrystal.
 */
import type { Graphics } from 'pixi.js';
import { hash } from './living/noise.ts';

export interface GemColour {
  light: string;
  dark: string;
  /** The light it gives. */
  glow: number;
}

export const GEMS: readonly GemColour[] = [
  { light: '#7df3ff', dark: '#2aa9d8', glow: 0x6eebff },
  { light: '#ff9df0', dark: '#c045c8', glow: 0xff82eb },
  { light: '#c3a6ff', dark: '#7048e0', glow: 0xaa82ff },
  { light: '#a8ffc9', dark: '#2fb98a', glow: 0x82ffbe },
];
export const gemColour = (i: number): GemColour => GEMS[i % GEMS.length]!;

/** How each crystal of a bunch leans, radians. */
export const LEANS = [-0.62, -0.3, 0.02, 0.34, 0.66] as const;
/** How tall one is, before the bunch's own scale. */
export const gemHeight = (x: number, i: number): number => 62 + hash(x + i) * 66;

/** A crystal's outline, and its light and dark sides, with its foot at (0, 0) and its tip straight up at `h`. */
export function facets(h: number): { shape: [number, number][]; lit: [number, number][]; shaded: [number, number][] } {
  const w = h * 0.2;
  return {
    shape: [[-w, 0], [-w, -h * 0.74], [0, -h], [w, -h * 0.74], [w, 0]],
    lit: [[-w, 0], [-w, -h * 0.74], [0, -h], [-w * 0.15, -h * 0.7], [-w * 0.15, 0]],
    shaded: [[w * 0.5, 0], [w * 0.5, -h * 0.78], [w, -h * 0.74], [w, 0]],
  };
}

/** One crystal growing from (x, y), leaning `turn` from straight up. */
export function drawGem(g: Graphics, x: number, y: number, h: number, turn: number, { light, dark }: Pick<GemColour, 'light' | 'dark'>): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const place = (points: [number, number][]) => points.flatMap(([px, py]) => [x + px * cos - py * sin, y + px * sin + py * cos]);
  const { shape, lit, shaded } = facets(h);
  g.poly(place(shape)).fill(dark);
  g.poly(place(lit)).fill(light);
  g.poly(place(shaded)).fill({ color: 0x000032, alpha: 0.25 });
}
