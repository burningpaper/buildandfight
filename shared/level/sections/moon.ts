/**
 * Moon Base's sections: craters to fly over, and long low slopes.
 *
 * Gravity on the moon is about a third of the usual, so a car at full speed
 * flies about 31 m off a 16° rim without a booster, and comes down slowly.
 * Steeper rims don't help: a kink that sharp robs the car of its run-up.
 *
 * A crater is never a trap. Its sides are gentle enough to drive, so a car
 * that falls short lands among the robots at the bottom, fights its way
 * across and climbs out of the far side. Flying over is the reward.
 */
import type { LevelBuilder } from '../builder.ts';
import { ramp, rampFoot, type GroundPoint } from '../features.ts';

const DEG = Math.PI / 180;
export const RIM_DEGREES = 16;
/** The widest crater a car clears from a rim no higher than the far side (LEVELS.md §4). */
export const WIDEST_CRATER_M = 25;
/** How steep a crater's sides are: under the 25° every road keeps to. */
const SIDE_DEGREES = 24;
const CLIMB_OUT_DEGREES = 20;
/** Room at the bottom for a robot and the start of the climb. */
const SMALLEST_FLOOR_M = 3;

export interface CraterOptions {
  /** From the near rim's lip to the far rim. */
  width: number;
  /** How far the floor lies below the road before it. */
  depth: number;
  /** How far the near rim stands above the road. */
  lip?: number;
  /** How much lower the ground is on the far side. */
  drop?: number;
}

/** A crater with a raised near rim to jump from. Ends just past the far rim. */
export function crater(b: LevelBuilder, options: CraterOptions) {
  const [x0, y0] = b.end;
  const { width, depth, lip = 2.2, drop = 0 } = options;
  const floorY = y0 - depth;
  const farY = y0 - drop;
  const rim = ramp(x0, y0, RIM_DEGREES, lip);
  const [lipX, lipY] = rim.lip;
  const farX = lipX + width;
  const floorStart = lipX + (lipY - floorY) / Math.tan(SIDE_DEGREES * DEG);

  // Work out the climb from the foot, then slide it along so it ends at the far rim.
  const climb: GroundPoint[] = rampFoot(0, floorY, CLIMB_OUT_DEGREES, 6);
  const [footX, footY] = climb[climb.length - 1]!;
  const climbLength = footX + (farY - footY) / Math.tan(CLIMB_OUT_DEGREES * DEG);
  const floorEnd = farX - climbLength;
  if (floorEnd - floorStart < SMALLEST_FLOOR_M) throw new Error(`the crater at ${x0.toFixed(0)} is too deep for its width`);

  b.road([
    ...rim.points,
    [floorStart, floorY],
    [floorEnd, floorY],
    ...climb.map(([x, y]): GroundPoint => [floorEnd + x, y]),
    [farX, farY],
    [farX + 2, farY + 0.3],
    [farX + 6, farY],
  ]);
  return { start: x0, lipX, lipY, floorStart, floorEnd, floorY, farX, farY, end: farX + 6 };
}

/** A long smooth slope up, or down with a negative `rise`: a moon hill, with no kinks to bounce off. */
export function longSlope(b: LevelBuilder, options: { rise: number; length: number }) {
  const [x0, y0] = b.end;
  const points: GroundPoint[] = [];
  const steps = Math.ceil(options.length / 4);
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    points.push([x0 + t * options.length, y0 + (options.rise * (1 - Math.cos(Math.PI * t))) / 2]);
  }
  b.road(points);
  return { start: x0, end: x0 + options.length };
}
