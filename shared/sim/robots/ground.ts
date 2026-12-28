/**
 * Robots on the ground: they follow it by looking down for it, rather than
 * being physics bodies, which keeps them predictable and cheap.
 */
import type { World } from 'planck';
import { groundBelow } from '../physicsWorld.ts';
import type { Robot } from './types.ts';

/**
 * Moves a robot `distance` along the ground. It won't climb a step taller
 * than `maxStepUp` or go over a drop deeper than `maxDrop`. Returns false,
 * without moving, when the way is blocked.
 */
export function rollAlong(world: World, robot: Robot, distance: number, maxStepUp: number, maxDrop: number): boolean {
  if (distance === 0) return true;
  const x = robot.x + distance;
  const ground = groundBelow(world, x, robot.y + maxStepUp, maxStepUp + maxDrop);
  if (ground === null) return false;
  robot.x = x;
  robot.y = ground;
  return true;
}

/** The ground under x, looking down from a little above `nearY`; `nearY` if none. */
export function groundNear(world: World, x: number, nearY: number): number {
  return groundBelow(world, x, nearY + 1, 6) ?? nearY;
}

/** Faces the car: 1 when it's to the right. */
export function faceToward(robot: Robot, x: number): void {
  if (x !== robot.x) robot.facing = x > robot.x ? 1 : -1;
}
