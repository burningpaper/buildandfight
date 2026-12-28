/**
 * Cloud Islands' own section: the crossing from one floating island to the
 * next. The islands themselves are Green Hills' meadows and hills
 * (`hills.ts`), since they're grass too.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelGust } from '../types.ts';

/** The middle of a car standing on the ground is about this high. */
const CAR_MIDDLE = 1;
/** Flat ground on either side, so a car meets the wind level and lands level. */
const RUN_UP = 8;
const LANDING = 10;
/** The wind picks you up this far before the edge, and puts you down this far after the next one. */
const PICK_UP = 3;
const PUT_DOWN = 5;

export interface CrossingOptions {
  id: string;
  /** Metres of cloud between the islands. */
  width: number;
  /** How much higher the next island is. */
  rise?: number;
  /** How far the wind lifts you above a straight line across. */
  arc?: number;
  puffs?: LevelGust['puffs'];
}

/**
 * The edge of an island, a gap, and the start of the next island, with a
 * gust blowing across. Reports where the edges are and the top of the ride,
 * which is where a sky chest can wait.
 */
export function crossing(b: LevelBuilder, options: CrossingOptions) {
  const { id, width, rise = 0, arc = 2.5, puffs } = options;
  const [x0, y0] = b.end;
  b.road([[x0 + RUN_UP, y0]]);
  const [lip, lipY] = b.end;
  b.gap(width, rise);
  const [farLip, farY] = b.end;
  b.road([[farLip + LANDING, farY]]);

  const from = lip - PICK_UP;
  const length = farLip + PUT_DOWN - from;
  const path: GroundPoint[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    path.push([from + length * t, lipY + CAR_MIDDLE + rise * t + arc * Math.sin(Math.PI * t)]);
  }
  b.gust({ id, path, ...(puffs ? { puffs } : {}) });
  const [topX, topY] = path[steps / 2]!;
  return { id, lip, lipY, farLip, farY, landed: farLip + LANDING, top: { x: topX, y: topY } };
}
