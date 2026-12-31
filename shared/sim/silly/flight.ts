/** The pieces the silly weapons' shots are made from. */
import { segmentHitsCircle } from '../cannon.ts';
import { firstWall } from '../physicsWorld.ts';
import { ifQuick, straightAt, type Muzzle, type Target } from '../turrets.ts';
import type { FlightContext, SillyHit, SillyId, SillyShot } from './types.ts';

/** A shot leaving the barrel at this speed. */
export function shotFrom(kind: SillyId, { x, y, angle, power }: Muzzle, speed: number, more: Partial<SillyShot> = {}): SillyShot {
  return { kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, fromX: x, fromY: y, n: 0, target: null, ...ifQuick(power), ...more };
}

export interface Move {
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** How far along the way the ground or a rock is, 0 to 1; Infinity if it's clear. */
  wall: number;
}

/** Moves a shot along by its speed, falling at `gravity` m/s². The caller decides what a wall does to it. */
export function advance(shot: SillyShot, { dt, world, gravityShare }: FlightContext, gravity = 0): Move {
  const from = { x: shot.x, y: shot.y };
  shot.vy -= gravity * gravityShare * dt;
  shot.age += dt;
  shot.x += shot.vx * dt;
  shot.y += shot.vy * dt;
  const to = { x: shot.x, y: shot.y };
  return { from, to, wall: firstWall(world, from, to) };
}

export const along = ({ from, to }: Move, share: number) => ({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });

/** Everything a shot this wide touches on the way, nearest first, up to the wall. */
export function touched(move: Move, targets: readonly Target[], radius = 0): { target: Target; share: number }[] {
  return targets
    .map((target) => ({ target, share: segmentHitsCircle(move.from, move.to, { ...target, radius: target.radius + radius }) }))
    .filter((t): t is { target: Target; share: number } => t.share !== null && t.share <= move.wall)
    .sort((a, b) => a.share - b.share);
}

export const hitOn = (target: Target, shells: number, shot: SillyShot, at: { x: number; y: number }): SillyHit => ({
  target, shells: shells * (shot.power ?? 1), x: at.x, y: at.y, vx: shot.vx, vy: shot.vy,
});

/** Everything within `reach` of a bang that no wall is in the way of. */
export function blast(at: { x: number; y: number }, reach: number, shells: number, shot: SillyShot, { world, targets }: FlightContext, except?: Target): SillyHit[] {
  return targets
    .filter((t) => t !== except && Math.hypot(t.x - at.x, t.y - at.y) - t.radius <= reach && firstWall(world, at, t) >= 1)
    .map((target) => ({ target, shells: shells * (shot.power ?? 1), ...at, vx: target.x - at.x, vy: target.y - at.y }));
}

/**
 * The angle to lob at so something thrown at `speed` and falling at `gravity`
 * lands on the target. `high`: the steep way, over a shield. Out of range, 45°
 * towards it.
 */
export function lobAngle(from: { x: number; y: number }, to: { x: number; y: number }, speed: number, gravity: number, high = false): number {
  const dx = Math.abs(to.x - from.x);
  const dy = to.y - from.y;
  if (gravity <= 0 || dx < 0.1) return straightAt(from, to);
  const root = speed ** 4 - gravity * (gravity * dx * dx + 2 * dy * speed * speed);
  const up = root < 0 ? Math.PI / 4 : Math.atan((speed * speed + (high ? 1 : -1) * Math.sqrt(root)) / (gravity * dx));
  return to.x >= from.x ? up : Math.PI - up;
}
