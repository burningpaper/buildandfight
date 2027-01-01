/**
 * The cannon (spec §8): one shell every 0.6 seconds for each cannon fitted.
 * How it aims is in turrets.ts.
 *
 * Shells are simple moving points, not physics bodies: they fly fast with a
 * little drop, stop at the ground or a rock, and hit a target when their path
 * passes within its radius. Checking the whole path each step (not just the
 * end point) means a fast shell can't skip through a small robot.
 */
import type { Body, World } from 'planck';
import { firstWall } from './physicsWorld.ts';
import { Turrets, ifQuick, type Mount, type Target } from './turrets.ts';

export const FIRE_INTERVAL_SECONDS = 0.6;
/**
 * Tapping Fire does this many times the damage of holding it (turrets.ts). At
 * 1.1, two cannons tapped flat out rushed six levels of eleven, not two.
 */
export const CANNON_QUICK = 1;
export const SHELL_SPEED = 24;
/** A little drop, so shells arc slightly instead of flying like lasers. */
export const SHELL_GRAVITY = 4;
export const SHELL_LIFE_SECONDS = 1.4;
/** What a grabber throws flies until it lands. This is only for a throw off the side of a level. */
export const ROCK_LIFE_SECONDS = 6;

export interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** A quick shot's share of a full one. */
  power?: number;
  /** A rock or scrap, thrown by a grabber (grabber.ts): it's slower, and falls faster. */
  rock?: boolean;
}

export type ShellOutcome =
  | { type: 'hit'; target: Target; x: number; y: number }
  | { type: 'landed'; x: number; y: number }
  | { type: 'flying' };

/** The angle to fire at to land on a target, allowing for the shell's drop. */
export function aimAngle(from: { x: number; y: number }, target: { x: number; y: number }, gravity = SHELL_GRAVITY): number {
  const dx = target.x - from.x;
  const flightTime = Math.hypot(dx, target.y - from.y) / SHELL_SPEED;
  const dropAllowance = 0.5 * gravity * flightTime * flightTime;
  return Math.atan2(target.y - from.y + dropAllowance, dx);
}

/**
 * The angle to fire at so a shell that also carries the shooter's speed meets
 * a moving target. `drift` is the target's velocity minus the shooter's. The
 * flight time depends on the aim point and the other way round, so it
 * settles on both in a few rounds.
 */
export function leadAngle(
  from: { x: number; y: number },
  target: { x: number; y: number },
  drift: { x: number; y: number },
  gravity = SHELL_GRAVITY,
): number {
  let dx = target.x - from.x;
  let dy = target.y - from.y;
  for (let i = 0; i < 4; i++) {
    const time = Math.min(SHELL_LIFE_SECONDS, Math.hypot(dx, dy) / SHELL_SPEED);
    dx = target.x - from.x + drift.x * time;
    dy = target.y - from.y + drift.y * time + 0.5 * gravity * time * time;
  }
  return Math.atan2(dy, dx);
}

/** A car's cannons: turrets (turrets.ts) that fire shells. */
export class Cannons {
  private readonly turrets: Turrets;

  /** `gravity`: how fast shells drop here. A free-aiming turret also allows for its own speed and the robot's, so the shell and the robot arrive together. */
  constructor(mounts: readonly Mount[], freeAim = false, gravity = SHELL_GRAVITY) {
    this.turrets = new Turrets(mounts, {
      reload: FIRE_INTERVAL_SECONDS,
      quick: CANNON_QUICK,
      freeAim,
      angleTo: (from, target, drift) => (drift ? leadAngle(from, target, drift, gravity) : aimAngle(from, target, gravity)),
    });
  }

  get count(): number {
    return this.turrets.mounts.length;
  }

  /** How far gun `i` has recharged, 0 to 1. */
  charge(i: number): number {
    return this.turrets.charge(i);
  }

  get aims(): readonly number[] {
    return this.turrets.aims;
  }

  /** Full shots fired in the last step. */
  get spent(): number {
    return this.turrets.spent;
  }

  /** Aims, counts down, and fires every ready cannon if `firing`. Returns the new shells. */
  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped: number | null = null): Shell[] {
    return this.turrets.update(dt, firing, chassis, targets, tapped).map(({ x, y, angle, power }) => {
      const carVelocity = chassis.getLinearVelocity();
      // Shells inherit the car's speed, so they never fall behind a speeding car.
      return { x, y, vx: Math.cos(angle) * SHELL_SPEED + carVelocity.x, vy: Math.sin(angle) * SHELL_SPEED + carVelocity.y, age: 0, ...ifQuick(power) };
    });
  }

  recharge(seconds: number): void {
    this.turrets.recharge(seconds);
  }

  /** As when the car is new (after a respawn). */
  reset(): void {
    this.turrets.reset();
  }
}

/**
 * Moves a shell one step. It stops at the first thing on its path: the
 * ground, a rock, or a target. Shells that fly too long just fade out.
 */
export function moveShell(shell: Shell, dt: number, world: World, targets: readonly Target[], gravity = SHELL_GRAVITY): ShellOutcome {
  const from = { x: shell.x, y: shell.y };
  shell.vy -= gravity * dt;
  const to = { x: shell.x + shell.vx * dt, y: shell.y + shell.vy * dt };
  shell.age += dt;

  const wallFraction = firstWall(world, from, to);
  let hit: { target: Target; fraction: number } | null = null;
  for (const target of targets) {
    const fraction = segmentHitsCircle(from, to, target);
    if (fraction !== null && fraction < (hit?.fraction ?? Infinity)) hit = { target, fraction };
  }

  if (hit && hit.fraction <= wallFraction) return { type: 'hit', target: hit.target, ...lerpPoint(from, to, hit.fraction) };
  if (wallFraction <= 1) return { type: 'landed', ...lerpPoint(from, to, wallFraction) };
  shell.x = to.x;
  shell.y = to.y;
  return shell.age >= (shell.rock ? ROCK_LIFE_SECONDS : SHELL_LIFE_SECONDS) ? { type: 'landed', x: to.x, y: to.y } : { type: 'flying' };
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
