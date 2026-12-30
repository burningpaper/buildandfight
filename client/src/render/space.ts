/**
 * The measures every drawing shares.
 *
 * The world layer is in metres, y down. Many drawings work in centimetres
 * instead, scaled back down, because Pixi chooses how smooth a circle is from
 * its size in local units, and one of radius 0.3 comes out as a polygon.
 */
import { FillGradient } from 'pixi.js';
import type { GroundPoint } from '../../../shared/level/features.ts';

/** Centimetres in a metre. */
export const CM = 100;
/** The design's artboards are drawn at this many px to the metre. */
export const PX_PER_M = 67;

/** The part of the level on screen, metres. */
export interface View {
  left: number;
  width: number;
}

/** Whether anything from `from` to `to` is on screen, or within `margin` metres of it. */
export function inSight({ left, width }: View, from: number, to = from, margin = 2): boolean {
  return to > left - margin && from < left + width + margin;
}

/** Level points as Pixi wants them: one flat list, y down. */
export function flip(points: readonly GroundPoint[]): number[] {
  return points.flatMap(([x, y]) => [x, -y]);
}

/** Colours evenly spaced from top to bottom. */
export function downwards(...colours: string[]): FillGradient {
  return new FillGradient({ start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: colours.map((color, i) => ({ offset: i / (colours.length - 1), color })) });
}
