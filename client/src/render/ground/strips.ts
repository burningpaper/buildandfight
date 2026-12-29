/**
 * The shapes behind the ground's look: long strips that follow the surface,
 * each wearing a texture. A strip hangs straight down from the line it
 * follows and is cut off where the earth ends, so grass on a thin arch never
 * dangles into the cave beneath it.
 *
 * Only sums here, no drawing. Metres, y up.
 */
import type { GroundPoint } from '../../../../shared/level/features.ts';

/** Steeper than this and a strip hanging straight down would be a sliver. */
const STEEPEST = 2.5;
/** However thin the earth, a strip is never thinner than this. */
const THINNEST_M = 0.16;
/** Looking this far to each side of an edge for which side is solid. */
const HAIR_M = 0.01;

export interface Column {
  x: number;
  y: number;
  /** How far down the strip goes here. */
  depth: number;
}

/** What a strip needs to be drawn: corners with y down, where each falls on the texture, and triangles. */
export interface Strip {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

/** The parts of a line that run rightwards and not too steeply: the tops of things. */
export function topRuns(line: readonly GroundPoint[]): GroundPoint[][] {
  const runs: GroundPoint[][] = [];
  let run: GroundPoint[] = [];
  const finish = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  line.forEach((point, i) => {
    const before = line[i - 1];
    if (before) {
      const dx = point[0] - before[0];
      if (dx <= 0 || Math.abs(point[1] - before[1]) > STEEPEST * dx) finish();
    }
    run.push(point);
  });
  finish();
  return runs;
}

/** The heights at which an upright line at x goes in or out of a shape. */
function crossings(shape: readonly GroundPoint[], x: number): number[] {
  const heights: number[] = [];
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [xi, yi] = shape[i]!;
    const [xj, yj] = shape[j]!;
    if (xi > x !== xj > x) heights.push(yi + ((x - xi) / (xj - xi)) * (yj - yi));
  }
  return heights;
}

/** How far down from (x, y) the earth goes before it ends or a cave begins, up to `most`. */
export function solidDepth(earth: readonly GroundPoint[][], caves: readonly GroundPoint[][], x: number, y: number, most: number): number {
  const ofEarth = earth.map((shape) => crossings(shape, x));
  const ofCaves = caves.map((shape) => crossings(shape, x));
  // Inside a shape, there's an odd number of its edges overhead.
  const within = (heights: number[], at: number) => heights.filter((height) => height > at).length % 2 === 1;
  const solid = (at: number) => ofEarth.some((heights) => within(heights, at)) && !ofCaves.some((heights) => within(heights, at));
  if (!solid(y - 2 * HAIR_M)) return 0;
  const below = [...ofEarth, ...ofCaves].flat().filter((at) => at < y - HAIR_M && at > y - most);
  const end = below.sort((a, b) => b - a).find((at) => !solid(at - HAIR_M));
  return end === undefined ? most : y - end;
}

/** Points along a run no more than `step` apart, each with how deep the strip can go there. */
export function columnsAlong(
  run: readonly GroundPoint[],
  step: number,
  most: number,
  earth: readonly GroundPoint[][],
  caves: readonly GroundPoint[][],
): Column[] {
  const columns: Column[] = [];
  const add = (x: number, y: number, lookAt = x) => columns.push({ x, y, depth: Math.max(THINNEST_M, solidDepth(earth, caves, lookAt, y, most)) });
  for (let i = 0; i < run.length - 1; i++) {
    const [ax, ay] = run[i]!;
    const [bx, by] = run[i + 1]!;
    const pieces = Math.max(1, Math.ceil((bx - ax) / step));
    for (let p = 0; p < pieces; p++) add(ax + ((bx - ax) * p) / pieces, ay + ((by - ay) * p) / pieces);
  }
  // The end can be the very edge of a cliff: measure the earth just inside it, not the drop outside.
  const [endX, endY] = run.at(-1)!;
  add(endX, endY, endX - HAIR_M / 2);
  return columns;
}

/** How far in from its end a strip starts to thin, metres. */
const ROUNDING_M = 0.45;

/**
 * Rounds off the ends of a run where nothing carries on from it, such as snow
 * stopping at a sheet of ice, so it doesn't end in a square cut.
 */
export function roundEnds(columns: readonly Column[], left: boolean, right: boolean, most: number): Column[] {
  const [first, last] = [columns[0]!, columns.at(-1)!];
  const rounded: Column[] = [];
  const thin = ({ x, y, depth }: Column): Column => {
    const from = Math.min(left ? x - first.x : Infinity, right ? last.x - x : Infinity) / ROUNDING_M;
    return { x, y, depth: from >= 1 ? depth : Math.min(depth, most * Math.sqrt(1 - (1 - from) ** 2)) };
  };
  columns.forEach((column, i) => {
    rounded.push(thin(column));
    const next = columns[i + 1];
    if (!next) return;
    const nearEnd = (left && column.x - first.x < ROUNDING_M) || (right && last.x - next.x < ROUNDING_M);
    const pieces = nearEnd ? Math.ceil((next.x - column.x) / (ROUNDING_M / 5)) : 1;
    for (let p = 1; p < pieces; p++) {
      const share = p / pieces;
      const mix = (a: number, b: number) => a + (b - a) * share;
      rounded.push(thin({ x: mix(column.x, next.x), y: mix(column.y, next.y), depth: mix(column.depth, next.depth) }));
    }
  });
  return rounded;
}

/**
 * Turns runs of columns into one strip. The texture is `period` metres long
 * and `above + below` tall, with the surface `above` from its top.
 *
 * Each piece keeps its place on the texture near zero, rather than counting
 * up along the level: a tablet's chip loses the detail in big numbers.
 */
export function stripOf(runs: readonly Column[][], { period, above, below }: { period: number; above: number; below: number }): Strip {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tall = above + below;
  for (const run of runs) {
    for (let i = 0; i < run.length - 1; i++) {
      const [a, b] = [run[i]!, run[i + 1]!];
      const u0 = a.x / period - Math.floor(a.x / period);
      const u1 = u0 + (b.x - a.x) / period;
      const first = positions.length / 2;
      for (const [{ x, y, depth }, u] of [[a, u0], [b, u1]] as const) {
        const down = Math.min(depth, below);
        positions.push(x, -y - above, x, -y + down);
        uvs.push(u, 0, u, (above + down) / tall);
      }
      indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }
  return { positions: new Float32Array(positions), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) };
}
