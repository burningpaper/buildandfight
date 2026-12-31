/**
 * Where each bit of a leaping Moltworm is. The simulation moves only its
 * head, along an arc; everything behind follows the same arc, out of the
 * same hole. All in metres, with y up.
 */
import type { Robot } from '../../../../shared/sim/robots/index.ts';

export interface PathPoint {
  x: number;
  /** Above the ground it leapt from. Below nothing, it is still down the hole. */
  y: number;
  /** How steeply it is going up, radians; negative on the way down. */
  steep: number;
}

const STEPS = 60;

/**
 * How far through its leap it is, 0 to 1. Read from where it is rather than
 * from its timer: how long a leap takes depends on the level's gravity.
 */
export function leapProgress(robot: Robot, wasLift: number): number {
  const across = robot.toX - robot.fromX;
  if (Math.abs(across) > 0.5) return Math.min(1, Math.max(0, (robot.x - robot.fromX) / across));
  if (robot.leapHeight <= 0) return 0;
  const half = Math.sqrt(Math.max(0, 1 - robot.lift / robot.leapHeight)) / 2;
  return robot.lift >= wasLift ? 0.5 - half : 0.5 + half;
}

function onArc(robot: Robot, t: number): PathPoint {
  const across = robot.toX - robot.fromX;
  return {
    x: robot.fromX + across * t,
    y: 4 * robot.leapHeight * t * (1 - t),
    steep: Math.atan2(4 * robot.leapHeight * (1 - 2 * t), Math.abs(across)),
  };
}

/** The points this far behind the head (nearest first), measured along the arc and then straight down the hole. */
export function pointsBehind(robot: Robot, t: number, distances: readonly number[]): PathPoint[] {
  const points: PathPoint[] = [];
  let from = onArc(robot, t);
  let walked = 0;
  for (let step = 1; step <= STEPS && points.length < distances.length; step++) {
    const to = onArc(robot, t * (1 - step / STEPS));
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    while (points.length < distances.length && distances[points.length]! <= walked + length) {
      const along = length === 0 ? 0 : (distances[points.length]! - walked) / length;
      points.push({ x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along, steep: to.steep });
    }
    walked += length;
    from = to;
  }
  for (const distance of distances.slice(points.length)) points.push({ x: robot.fromX, y: walked - distance, steep: Math.PI / 2 });
  return points;
}
