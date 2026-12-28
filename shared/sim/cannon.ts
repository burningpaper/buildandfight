/**
 * The cannon (spec §8): one shell every 0.6 seconds for each cannon fitted,
 * aimed by itself at the nearest target within 35° of straight ahead,
 * because aiming precisely with a thumb on a touch screen is no fun.
 *
 * Shells are simple moving points, not physics bodies: they fly fast with a
 * little drop, stop at the ground or a rock, and hit a target when their path
 * passes within its radius. Checking the whole path each step (not just the
 * end point) means a fast shell can't skip through a small robot.
 */
import { Vec2, type Body, type World } from 'planck';
import type { Build } from '../build.ts';
import { partPlacements } from '../placements.ts';
import { CATEGORY } from './physicsWorld.ts';
import { artToLocal } from './vehicle.ts';

export const FIRE_INTERVAL_SECONDS = 0.6;
export const AIM_CONE_DEGREES = 35;
/** Targets further than this are out of reach of the auto-aim. */
export const AIM_RANGE_M = 25;
export const SHELL_SPEED = 24;
/** A little drop, so shells arc slightly instead of flying like lasers. */
export const SHELL_GRAVITY = 4;
export const SHELL_LIFE_SECONDS = 1.4;

/** Where the barrel ends in cannon.svg (196 × 82): the right edge, 34 down. */
const MUZZLE_IN_ART = { x: 196 / 196, y: 34 / 82 };

/** Something a shell can hit: a robot, the boss's shield, a practice target. */
export interface Target {
  id: string;
  x: number;
  y: number;
  /** Hit radius, metres. */
  radius: number;
  /** Damage one shell does to it. */
  shellDamage: number;
}

export interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

export type ShellOutcome =
  | { type: 'hit'; target: Target; x: number; y: number }
  | { type: 'landed'; x: number; y: number }
  | { type: 'flying' };

/** Muzzle positions in chassis-local metres, one per cannon fitted. */
export function muzzles(build: Build): Vec2[] {
  return partPlacements(build)
    .filter((p) => p.part === 'cannon')
    .map(({ rect }) => artToLocal(rect.x + rect.w * MUZZLE_IN_ART.x, rect.y + rect.h * MUZZLE_IN_ART.y));
}

/**
 * The target to shoot at from `from`, facing `facing` radians: the nearest
 * one within the cone and in range, or null. Pure, for the tests.
 */
export function pickTarget(from: { x: number; y: number }, facing: number, targets: readonly Target[]): Target | null {
  const cone = (AIM_CONE_DEGREES * Math.PI) / 180;
  let best: Target | null = null;
  let bestDistance = Infinity;
  for (const target of targets) {
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance > AIM_RANGE_M || distance >= bestDistance) continue;
    const bearing = Math.atan2(dy, dx);
    const off = Math.abs(Math.atan2(Math.sin(bearing - facing), Math.cos(bearing - facing)));
    if (off <= cone) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}

/** The angle to fire at to land on a target, allowing for the shell's drop. */
export function aimAngle(from: { x: number; y: number }, target: { x: number; y: number }): number {
  const dx = target.x - from.x;
  const flightTime = Math.hypot(dx, target.y - from.y) / SHELL_SPEED;
  const dropAllowance = 0.5 * SHELL_GRAVITY * flightTime * flightTime;
  return Math.atan2(target.y - from.y + dropAllowance, dx);
}

/** A car's cannons: their cooldowns, firing while the button is held. */
export class Cannons {
  private readonly cooldowns: number[];

  constructor(readonly muzzlesLocal: readonly Vec2[]) {
    // Two cannons take turns, so they fire twice as often rather than in pairs.
    this.cooldowns = muzzlesLocal.map((_, i) => (i * FIRE_INTERVAL_SECONDS) / Math.max(1, muzzlesLocal.length));
  }

  get count(): number {
    return this.muzzlesLocal.length;
  }

  /** Counts down, and fires every ready cannon if `firing`. Returns the new shells. */
  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[]): Shell[] {
    const shells: Shell[] = [];
    for (let i = 0; i < this.cooldowns.length; i++) {
      this.cooldowns[i] = Math.max(0, this.cooldowns[i]! - dt);
      if (!firing || this.cooldowns[i]! > 0) continue;
      this.cooldowns[i] = FIRE_INTERVAL_SECONDS;
      shells.push(this.fire(this.muzzlesLocal[i]!, chassis, targets));
    }
    return shells;
  }

  /** Back to ready, staggered, as when the car is new (after a respawn). */
  reset(): void {
    this.cooldowns.forEach((_, i) => (this.cooldowns[i] = (i * FIRE_INTERVAL_SECONDS) / this.cooldowns.length));
  }

  private fire(muzzleLocal: Vec2, chassis: Body, targets: readonly Target[]): Shell {
    const muzzle = chassis.getWorldPoint(muzzleLocal);
    const facing = chassis.getAngle();
    const target = pickTarget(muzzle, facing, targets);
    const angle = target ? aimAngle(muzzle, target) : facing;
    const carVelocity = chassis.getLinearVelocity();
    return {
      x: muzzle.x,
      y: muzzle.y,
      // Shells inherit the car's speed, so they never fall behind a speeding car.
      vx: Math.cos(angle) * SHELL_SPEED + carVelocity.x,
      vy: Math.sin(angle) * SHELL_SPEED + carVelocity.y,
      age: 0,
    };
  }
}

/**
 * Moves a shell one step. It stops at the first thing on its path: the
 * ground, a rock, or a target. Shells that fly too long just fade out.
 */
export function moveShell(shell: Shell, dt: number, world: World, targets: readonly Target[]): ShellOutcome {
  const from = { x: shell.x, y: shell.y };
  shell.vy -= SHELL_GRAVITY * dt;
  const to = { x: shell.x + shell.vx * dt, y: shell.y + shell.vy * dt };
  shell.age += dt;

  let wallFraction = Infinity;
  world.rayCast(new Vec2(from.x, from.y), new Vec2(to.x, to.y), (fixture, _point, _normal, fraction) => {
    if ((fixture.getFilterCategoryBits() & (CATEGORY.ground | CATEGORY.prop)) === 0) return -1;
    wallFraction = Math.min(wallFraction, fraction);
    return fraction;
  });

  let hit: { target: Target; fraction: number } | null = null;
  for (const target of targets) {
    const fraction = segmentHitsCircle(from, to, target);
    if (fraction !== null && fraction < (hit?.fraction ?? Infinity)) hit = { target, fraction };
  }

  if (hit && hit.fraction <= wallFraction) return { type: 'hit', target: hit.target, ...lerpPoint(from, to, hit.fraction) };
  if (wallFraction <= 1) return { type: 'landed', ...lerpPoint(from, to, wallFraction) };
  shell.x = to.x;
  shell.y = to.y;
  return shell.age >= SHELL_LIFE_SECONDS ? { type: 'landed', x: to.x, y: to.y } : { type: 'flying' };
}

/** Where along a→b (0..1) the segment first enters the circle, or null. */
export function segmentHitsCircle(
  a: { x: number; y: number },
  b: { x: number; y: number },
  circle: { x: number; y: number; radius: number },
): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - circle.x;
  const fy = a.y - circle.y;
  const c = fx * fx + fy * fy - circle.radius * circle.radius;
  if (c <= 0) return 0; // already inside
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return null;
  const half = fx * dx + fy * dy;
  const discriminant = half * half - lengthSq * c;
  if (discriminant < 0) return null;
  const t = (-half - Math.sqrt(discriminant)) / lengthSq;
  return t >= 0 && t <= 1 ? t : null;
}

function lerpPoint(a: { x: number; y: number }, b: { x: number; y: number }, t: number): { x: number; y: number } {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
