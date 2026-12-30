/**
 * Ground shapes the level is built from. The level data and the physics tests
 * both use these, so a test that says "the gap needs the booster" is testing
 * the very same gap the player meets.
 *
 * All values are metres, x to the right, y up.
 */
export type GroundPoint = [number, number];

/**
 * The booster jump (spec §7, 60–95 m). Tuned by headless tests at full speed
 * (a downhill run-up gets every build to its top speed): without the booster
 * a car's centre comes back to lip height 9–14 m out; with it, 20–25 m out.
 * The spec's 13 m was cleared without the booster, so the gap is 17 m: the
 * front of a car without a booster drops below the far edge, and the back of
 * a boosted car is still clear of it.
 */
export const JUMP = {
  rampDegrees: 20,
  rampRise: 2,
  /** Radius of the curve where flat ground turns into the ramp, so the suspension isn't kicked. */
  rampFootRadius: 8,
  gapWidth: 17,
  /** How far below the lip the lower road runs. */
  lowerRoadDrop: 5.7,
  /** Smallest flat run-up the level must give before the ramp. */
  minRunUp: 15,
} as const;

const DEG = Math.PI / 180;

/** Points of a smooth curve from flat ground up to a slope of `degrees`. */
export function rampFoot(startX: number, baseY: number, degrees: number, radius: number, steps = 10): GroundPoint[] {
  const points: GroundPoint[] = [];
  const end = degrees * DEG;
  for (let i = 1; i <= steps; i++) {
    const t = (end * i) / steps;
    points.push([startX + radius * Math.sin(t), baseY + radius - radius * Math.cos(t)]);
  }
  return points;
}

/**
 * A ramp starting at `startX` on ground at `baseY`, rising to a lip.
 * Returns the points up to and including the lip.
 */
export function ramp(startX: number, baseY: number, degrees: number = JUMP.rampDegrees, rise: number = JUMP.rampRise): {
  points: GroundPoint[];
  lip: GroundPoint;
} {
  const foot = rampFoot(startX, baseY, degrees, JUMP.rampFootRadius);
  const [fx, fy] = foot[foot.length - 1]!;
  const lip: GroundPoint = [fx + (baseY + rise - fy) / Math.tan(degrees * DEG), baseY + rise];
  return { points: [...foot, lip], lip };
}

/** Even slopes in a straight line, for hills. */
export function slope(from: GroundPoint, degrees: number, length: number): GroundPoint {
  return [from[0] + length * Math.cos(degrees * DEG), from[1] + length * Math.sin(degrees * DEG)];
}

/**
 * A long slope eased in and out so it has no kinks, up (or down, with a
 * negative `rise`) over `length`, in `steps` straight pieces. Its steepest
 * point is `rise × π / (2 × length)`.
 */
export function smoothSlope([x, y]: GroundPoint, length: number, rise: number, steps: number): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    points.push([x + t * length, y + (rise * (1 - Math.cos(Math.PI * t))) / 2]);
  }
  return points;
}
