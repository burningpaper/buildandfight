/**
 * Dusty Dunes' sections. The desert is about the ground under your wheels,
 * so its sections are mostly kinds of ground: sand (slow for plain wheels),
 * rock (fast), and sinking pits (stop in one and the sand swallows you).
 *
 * Every hill here is a smooth hump of sand no steeper than about 20°, which
 * a car with the starter parts climbs on plain wheels (LEVELS.md §4 says sand
 * is fine up to 25°).
 *
 * Like the Green Hills sections, each starts where the road has got to and
 * returns its places; the level puts the robots and scenery on top.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';

const DEG = Math.PI / 180;

/** Smooth humps of sand: `count` of them, each `width` long and `height` tall. */
export function dunes(fromX: number, y: number, count: number, width: number, height: number): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let i = 0; i < count; i++) {
    for (let s = 1; s <= 12; s++) {
      const t = s / 12;
      points.push([fromX + (i + t) * width, y + (height * (1 - Math.cos(2 * Math.PI * t))) / 2]);
    }
  }
  return points;
}

/** A straight slope from `from` to height `toY` at `degrees`. */
function slopeTo(from: GroundPoint, toY: number, degrees: number): GroundPoint {
  return [from[0] + Math.abs(toY - from[1]) / Math.tan(degrees * DEG), toY];
}

/** Flat rock, `length` long: the fast ground. */
export function rock(b: LevelBuilder, length: number) {
  const [x0, y0] = b.end;
  b.road([[x0 + length, y0]], { style: 'rock' });
  return { start: x0, end: x0 + length };
}

/** `flat` metres of flat sand, then `count` dunes, each `width` long and `height` tall, then `flatAfter` more flat. */
export function sand(b: LevelBuilder, options: { flat?: number; count?: number; width?: number; height?: number; flatAfter?: number }) {
  const [x0, y0] = b.end;
  const flat = options.flat ?? 0;
  const count = options.count ?? 0;
  const width = options.width ?? 16;
  const points: GroundPoint[] = flat > 0 ? [[x0 + flat, y0]] : [];
  points.push(...dunes(x0 + flat, y0, count, width, options.height ?? 1.8));
  const end = x0 + flat + count * width + (options.flatAfter ?? 0);
  if (options.flatAfter) points.push([end, y0]);
  b.road(points, { surface: 'sand', style: 'sand' });
  return { start: x0, dunesStart: x0 + flat, end };
}

/** A rock shelf: up at 15° to `height`, along the top, down again, and 2 m of flat. `length` in all. */
export function rockShelf(b: LevelBuilder, options: { height: number; length: number }) {
  const [x0, y0] = b.end;
  const end = x0 + options.length;
  const up = slopeTo([x0, y0], y0 + options.height, 15);
  const topEnd = end - options.height / Math.tan(15 * DEG) - 2;
  const down = slopeTo([topEnd, y0 + options.height], y0, 15);
  b.road([up, [topEnd, y0 + options.height], down, [end, y0]], { style: 'rock' });
  return { start: x0, top: y0 + options.height, topStart: up[0], topEnd, end };
}

/** A hollow of sinking sand, `width` across and `depth` deep, shaped like an upside-down dune. */
export function sinkingPit(b: LevelBuilder, options: { width: number; depth: number }) {
  const [x0, y0] = b.end;
  b.road(dunes(x0, y0, 1, options.width, -options.depth), { surface: 'sinking', style: 'sinking' });
  return { pit: [x0, x0 + options.width] as const };
}

/**
 * A long smooth slope of sand, up (or down, with a negative `rise`) over
 * `length`, eased in and out so it has no kinks. Its steepest point is
 * `rise × π / (2 × length)`: keep that near 10° (length ≈ 9 × rise) and
 * plain wheels still make it up, slowly, while paddle wheels romp up it.
 */
export function sandSlope(b: LevelBuilder, options: { rise: number; length: number }) {
  const [x0, y0] = b.end;
  const points: GroundPoint[] = [];
  for (let s = 1; s <= 20; s++) {
    const t = s / 20;
    points.push([x0 + t * options.length, y0 + (options.rise * (1 - Math.cos(Math.PI * t))) / 2]);
  }
  b.road(points, { surface: 'sand', style: 'sand' });
  const steepest = (Math.atan((options.rise * Math.PI) / (2 * options.length)) * 180) / Math.PI;
  return { start: x0, end: x0 + options.length, top: y0 + options.rise, steepest };
}
