/**
 * Spooky Manor's own sections: creaky floors with a cellar underneath, and
 * swinging chandeliers. The hills and stairs between are Green Hills'
 * (`hills.ts`).
 *
 * A creaky floor is a row of boards over a pit. Each board gives way a moment
 * after somebody gets on it. Keep going and you're over; stop, and you drop
 * into the cellar, where a slope leads up and out at the far end. So falling
 * costs nothing but the surprise, and there may be something down there worth
 * falling for. Out of doors the pit can hold a bog instead, and that puts you
 * back at the flag.
 */
import type { LevelBuilder } from '../builder.ts';
import { ramp, type GroundPoint } from '../features.ts';
import type { LevelWreckingBall } from '../types.ts';

export interface LevelBoard {
  id: string;
  from: number;
  to: number;
}

export interface LevelCreakyFloor {
  id: string;
  /** The two rims. */
  from: number;
  to: number;
  /** The top of the boards. */
  y: number;
  /** The floor of the pit. */
  bottom: number;
  /** Seconds a board holds once somebody is on it. */
  holds: number;
  boards: LevelBoard[];
  /** Green bog in the pit, up to here. */
  bog?: number;
}

/** A light beside the road, standing on the ground at (x, y). Pumpkins always burn; the others light as somebody passes. */
export interface LevelLamp {
  id: string;
  kind: 'pumpkin' | 'lantern' | 'candles';
  x: number;
  y: number;
}

/** A stretch of the level indoors, for drawing: its back wall goes from under its lowest floor up to `ceiling`. */
export interface LevelRoom {
  id: string;
  kind: 'hall' | 'gallery' | 'attic' | 'cellar';
  from: number;
  to: number;
  floor: number;
  ceiling: number;
}

/** From `from` on, this much of the light is gone, 0 to 1. */
export interface LevelDark {
  from: number;
  share: number;
}

export interface LevelManor {
  floors: LevelCreakyFloor[];
  lamps: LevelLamp[];
  rooms: LevelRoom[];
  dark: LevelDark[];
  /** Headstones, for drawing. */
  graves: { x: number; y: number; scale: number }[];
}

/** A missing board leaves a hole this wide: a rolling car clears it, a dawdling one drops in. */
const HOLE_M = 2.6;
/** The pit's end wall has a slope this steep to drive out by. */
export const WAY_OUT_DEGREES = 20;
/** Enough flat at the bottom for a heavy car without an engine to get going again. */
const PIT_FLAT_M = 10;

export interface CreakyOptions {
  id: string;
  /** Boards and holes from left to right. All the boards are as wide as each other. */
  row: readonly ('board' | 'hole')[];
  holds: number;
  depth?: number;
  flat?: number;
  /** Bog in the pit, this far below the boards. */
  bogDown?: number;
}

/** Boards over a pit. Ends on solid floor a few metres past the far rim. */
export function creakyFloor(b: LevelBuilder, { id, row, holds, depth = 4.5, flat = PIT_FLAT_M, bogDown }: CreakyOptions): LevelCreakyFloor {
  const [from, y] = b.end;
  const bottom = y - depth;
  const out = ramp(from + flat, bottom, WAY_OUT_DEGREES, depth);
  const [to] = out.lip;
  // The top of the slope is rounded off, so nobody's belly catches on it.
  const wayOut: GroundPoint[] = [[from + flat, bottom], ...out.points.slice(0, -1), [to - 1.4, y - 0.45], [to, y - 0.12], [to + 1.5, y]];
  const end: GroundPoint = [to + 5, y];
  b.roadOnly([[from, bottom], ...wayOut, end]);
  // The pit is drawn as a hollow in solid ground.
  b.skyline([[to + 1.5, y], end]);
  b.cave([[from, y], [from, bottom], ...wayOut]);
  b.stroke('rock', [[from, bottom], ...wayOut.slice(0, -1)]);
  b.stroke(b.edgeStyle, [[to, y - 0.12], [to + 1.5, y], end]);
  const floor = { id, from, to, y, bottom, holds, boards: boardsOf(id, row, from, to) };
  if (bogDown === undefined) return floor;
  const bog = y - bogDown;
  b.water({ id: `${id}-bog`, from, to, y: bog });
  return { ...floor, bog };
}

function boardsOf(id: string, row: CreakyOptions['row'], from: number, to: number): LevelBoard[] {
  const holes = row.filter((piece) => piece === 'hole').length;
  const width = (to - from - holes * HOLE_M) / (row.length - holes);
  const boards: LevelBoard[] = [];
  let x = from;
  for (const piece of row) {
    const next = x + (piece === 'hole' ? HOLE_M : width);
    if (piece === 'board') boards.push({ id: `${id}-${boards.length + 1}`, from: x, to: next });
    x = next;
  }
  return boards;
}

/** A chandelier on a long rope, swinging over the floor at (x, y). Its middle comes this low, and at the ends of its swing there's room to drive under. */
const CHANDELIER = { radius: 0.8, lowest: 1.5, rope: 7.2, degrees: 52, period: 5.4 } as const;

export function chandelier(id: string, [x, y]: GroundPoint, start = 0): LevelWreckingBall {
  const { radius, lowest, rope, degrees, period } = CHANDELIER;
  return { id, radius, motion: { kind: 'swing', pivot: [x, y + lowest + rope], length: rope, degrees, period, start } };
}
