/**
 * Frozen Peak's sections. The mountain is two kinds of ground: snow, which
 * grips like ordinary ground, and ice, where plain tyres hardly grip at all
 * (spiked wheels don't care).
 *
 * The level's base ground is snow, so Green Hills' climbs, descents and
 * booster gap work here unchanged, as snowy slopes. These sections add the
 * ice. The one rule that shapes them: a car starting from a standstill on
 * ice grips far less than one with a run-up, so an icy slope that goes up
 * is never steeper than about 8° (LEVELS.md §4 says keep it under 10°).
 * Going down, ice can be as steep as you like: that's the fun.
 *
 * Each section starts where the road has got to and returns its places; the
 * level puts the robots and scenery on top.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import { rolling } from './hills.ts';

const ICE = { surface: 'ice', style: 'ice' } as const;
/** The steepest an icy slope may climb, in degrees. */
export const ICE_CLIMB_LIMIT = 8;

const degreesOf = (radians: number) => (radians * 180) / Math.PI;

/**
 * A sheet of ice, `length` long. With `humps`, it rolls over that many low
 * humps first (`humpWidth` long and `humpHeight` tall; the defaults keep
 * their sides under the ice-climbing limit).
 */
export function iceSheet(b: LevelBuilder, options: { length: number; humps?: number; humpWidth?: number; humpHeight?: number }) {
  const [x0, y0] = b.end;
  const humps = options.humps ?? 0;
  const width = options.humpWidth ?? 14;
  const height = options.humpHeight ?? 0.5;
  // A cosine hump's steepest side is height × π / width.
  const steepest = degreesOf(Math.atan((height * Math.PI) / width));
  if (humps && steepest > ICE_CLIMB_LIMIT) throw new Error(`icy humps at ${x0} are ${steepest.toFixed(1)}° steep`);
  const points: GroundPoint[] = humps ? rolling(x0, y0, humps, width, height) : [];
  points.push([x0 + options.length, y0]);
  b.road(points, ICE);
  return { start: x0, end: x0 + options.length };
}

/**
 * A long smooth slope of ice, up (or down, with a negative `rise`) over
 * `length`, eased in and out so there are no kinks. Its steepest point is
 * `rise × π / (2 × length)`. Going up, that must stay under the ice-climbing
 * limit; going down, anything up to 25° is allowed.
 */
export function iceSlope(b: LevelBuilder, options: { rise: number; length: number }) {
  const [x0, y0] = b.end;
  const steepest = degreesOf(Math.atan((Math.abs(options.rise) * Math.PI) / (2 * options.length)));
  if (options.rise > 0 && steepest > ICE_CLIMB_LIMIT) throw new Error(`the icy slope at ${x0} climbs at ${steepest.toFixed(1)}°`);
  const points: GroundPoint[] = [];
  const steps = Math.max(20, Math.ceil(options.length / 4));
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    points.push([x0 + t * options.length, y0 + (options.rise * (1 - Math.cos(Math.PI * t))) / 2]);
  }
  b.road(points, ICE);
  return { start: x0, end: x0 + options.length, top: Math.max(y0, y0 + options.rise), bottom: Math.min(y0, y0 + options.rise), steepest };
}

/**
 * A snowy ledge: `flat` metres of snow, then a sheer drop of `drop` metres.
 * The road carries on from the foot of the drop.
 */
export function ledge(b: LevelBuilder, options: { flat: number; drop: number }) {
  const [x0, y0] = b.end;
  const edge = x0 + options.flat;
  b.road([[edge, y0], [edge, y0 - options.drop]]);
  return { start: x0, edge, foot: y0 - options.drop };
}

/**
 * An ice tunnel, `length` long: the mountain runs on over the top while the
 * icy road goes through underneath, `height` metres under the roof. Icicles
 * hang from the roof, `icicles` of them, evenly spaced, named `<id>-<n>`.
 * They're kept back from both ends, so nothing drops on you at the mouth.
 */
export function iceTunnel(b: LevelBuilder, options: { id: string; length: number; height: number; icicles: number }) {
  const [x0, y0] = b.end;
  const x1 = x0 + options.length;
  const roof = y0 + options.height;
  const top = roof + 1.2;
  b.roadOnly([[x1, y0]], 'ice');
  b.skyline([[x0, top], [x1, top], [x1, y0]]);
  b.stroke(b.edgeStyle, [[x0, top], [x1, top]]);
  b.stroke('ice', [[x0, y0], [x1, y0]]);
  b.cave([[x0, y0], [x1, y0], [x1, roof], [x0, roof]]);
  b.solid(`${options.id}-roof`, [[x0, roof], [x1, roof], [x1, top], [x0, top]]);
  const margin = 4;
  const spacing = (options.length - 2 * margin) / Math.max(1, options.icicles - 1);
  const icicles: number[] = [];
  for (let i = 0; i < options.icicles; i++) {
    const x = x0 + margin + i * spacing;
    icicles.push(x);
    b.icicle({ id: `${options.id}-${i + 1}`, x, y: roof });
  }
  return { start: x0, end: x1, roof, icicles };
}
