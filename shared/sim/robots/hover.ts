/** What the robots that fly have in common: keeping over their prey, and at the right height. */
import type { World } from 'planck';
import { groundBelow } from '../physicsWorld.ts';
import { ceilingAbove } from './ceiling.ts';
import { ANTI_AIR, ROBOTS } from './kinds.ts';
import type { BrainContext, Robot } from './types.ts';

/** This close to its prey, side to side, it flies over the same ground, metres. */
const BESIDE_M = 3;
/** How far down it looks from its prey's height: helicopters fly high. */
const LOOK_DOWN_M = 20;

/** Flies along the level towards x, no faster than `speed`. */
export function flyTowards(robot: Robot, x: number, speed: number, ctx: BrainContext): void {
  const step = speed * ctx.dt;
  robot.x += Math.max(-step, Math.min(step, x - robot.x));
  const ground = groundUnder(ctx, robot);
  // Up high, when the ground steps away (a gap, a cliff), it doesn't jump with it.
  if (ctx.prey.flying) robot.lift = Math.max(Math.min(0, robot.lift), robot.lift + robot.y - ground);
  robot.y = ground;
}

/** Climbs to hover this far over a helicopter, but never up into a roof; over a car, comes back down to its usual height. */
export function climbAfter(robot: Robot, ctx: BrainContext, above: number): void {
  const { prey, dt } = ctx;
  const want = prey.flying ? liftOver(robot, prey, above, ctx.world) : 0;
  const step = ANTI_AIR.buzzboltClimb * dt;
  robot.lift += Math.max(-step, Math.min(step, want - robot.lift));
}

/** The lift that puts its middle so far over `from`, or as far as there's room for: inside the rock nobody could hit it. */
export function liftOver(robot: Robot, from: { x: number; y: number }, above: number, world: World): number {
  const { radius, centreHeight } = ROBOTS[robot.kind];
  const roof = ceilingAbove(world, from.x, from.y, above + radius);
  return Math.max(0, Math.min(from.y + above, (roof ?? Infinity) - radius) - robot.y - centreHeight);
}

/**
 * Flying robots keep track of the ground below, for their height and for
 * where what they drop will land. Beside its prey that's whatever the prey is
 * over: one that follows somebody up a ledge has to come up with them, or it
 * would fly on inside the rock, where nobody could hit it. Not if the prey is
 * on a ceiling: the surface beside it is the wrong side of the hall.
 */
function groundUnder(ctx: BrainContext, robot: Robot): number {
  const { prey, world } = ctx;
  const beside = prey.down !== -1 && Math.abs(prey.x - robot.x) < BESIDE_M;
  const shared = beside ? groundBelow(world, robot.x, prey.y + 0.5, LOOK_DOWN_M) : null;
  // Look down from where it flies, so a roof above it never counts.
  return shared ?? groundBelow(world, robot.x, robot.y + ROBOTS[robot.kind].centreHeight, 8) ?? robot.y;
}
