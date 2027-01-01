/** What shines in a dark level, whichever it is: what's worth finding, and whatever can hurt you. Spooky Manor and Crystal Caverns. */
import type { LevelData } from '../../../../shared/level/types.ts';
import type { ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { ROBOTS, type Robot } from '../../../../shared/sim/robots/index.ts';
import type { Light } from '../darkness.ts';
import type { LiveLayer } from '../living/live.ts';
import { CM, inSight, type View } from '../space.ts';

/** Flags, chests and the gate. They never change. */
export function findsLight({ checkpoints, chests, caches, gate }: LevelData): Light[] {
  return [
    ...checkpoints.map(({ x, y }) => ({ x, y: y + 1.5, reach: 3, strength: 0.8 })),
    ...chests.map(({ x, y }) => ({ x, y: y + 0.7, reach: 3.4, strength: 1 })),
    ...caches.map(({ x, y }) => ({ x, y: y + 0.6, reach: 2.8, strength: 0.95 })),
    ...(gate ? [{ x: gate.x, y: gate.y + 3.2, reach: 6.5, strength: 0.95 }] : []),
  ];
}

/** Robots and what they fire. `time` is for the slow beat of their eyes. */
export function robotsLight({ robots }: ExploreRun, view: View, lights: Light[], shining: LiveLayer, time: number): void {
  for (const robot of robots.robots) {
    if (robot.state === 'destroyed' || robot.state === 'away' || !inSight(view, robot.x)) continue;
    const { radius, centreHeight } = ROBOTS[robot.kind];
    const y = robot.y + robot.lift + centreHeight;
    lights.push({ x: robot.x, y, reach: radius + 1.9, strength: 0.85 });
    drawStare(shining, robot, y, radius, time);
  }
  for (const { x, y } of robots.bullets) lights.push({ x, y, reach: 1.6, strength: 0.9 });
  for (const { x, y } of robots.rockets) lights.push({ x, y, reach: 2.4, strength: 0.95 });
  for (const { x, y } of robots.pickups) lights.push({ x, y: y + 0.4, reach: 2, strength: 0.9 });
}

/** A glow round a robot like the shine of its eyes: yellow asleep, red once it has seen you. */
function drawStare(shining: LiveLayer, robot: Robot, y: number, radius: number, time: number): void {
  const awake = robot.state !== 'asleep';
  const pulse = 0.85 + 0.15 * Math.sin(time * 3 + robot.homeX);
  shining.glow(robot.x * CM, -y * CM, (radius + 0.8) * CM, awake ? 0xff5a3c : 0xffd23c, (awake ? 0.34 : 0.26) * pulse);
}

export function fencesLight({ fences }: ExploreRun, view: View, lights: Light[]): void {
  for (const { open, fight: { x, y } } of fences.fences) {
    if (open || !inSight(view, x)) continue;
    for (const up of [1, 4, 7]) lights.push({ x, y: y + up, reach: 3.4, strength: 0.8 });
  }
}
