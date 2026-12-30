/**
 * The cannon (spec §8): one shell every 0.6 seconds for each cannon fitted,
 * aimed by itself, because aiming precisely with a thumb on a touch screen
 * is no fun. It turns to the nearest target within 35° of straight ahead,
 * and if there's none, to the nearest one anywhere in range, behind the car
 * too: robots chase you (Milestone 9), so the turret swings round to fight
 * them. With nothing to shoot it turns back to face forward.
 *
 * A helicopter aims differently ("free aim"): its targets are mostly below
 * it, and it moves in every direction. Its turret turns all the way round,
 * picks the nearest robot wherever it is, and allows for its own speed and
 * the robot's, so the shell and the robot arrive together.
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
import { wrapAngle } from './angles.ts';
import { artToLocal } from './vehicleBody.ts';

export const FIRE_INTERVAL_SECONDS = 0.6;
export const AIM_CONE_DEGREES = 35;
/** Targets further than this are out of reach of the auto-aim. */
export const AIM_RANGE_M = 25;
/**
 * A rocket this close comes before everything else. Further off it's just
 * another target, so a Blockhead's salvo doesn't soak up every shell while
 * its shield is down.
 */
export const URGENT_RANGE_M = 10;
export const SHELL_SPEED = 24;
/** A little drop, so shells arc slightly instead of flying like lasers. */
export const SHELL_GRAVITY = 4;
export const SHELL_LIFE_SECONDS = 1.4;
/** What a grabber throws flies until it lands. This is only for a throw off the side of a level. */
export const ROCK_LIFE_SECONDS = 6;

/** Where the turret turns in cannon.svg (196 × 82): the middle of the dome, on the barrel's line. */
export const PIVOT_IN_ART = { x: 56 / 196, y: 34 / 82 };
/** Where the barrel ends in cannon.svg: the right edge, 34 down. */
const MUZZLE_IN_ART = { x: 196 / 196, y: 34 / 82 };
/** How fast the turret swings round, radians a second. */
export const TURN_SPEED = 9;
/** How far the barrel tips up and down from level (either way round). */
export const MAX_ELEVATION = (75 * Math.PI) / 180;
export const MIN_ELEVATION = (-35 * Math.PI) / 180;

/** Something a shell can hit: a robot, the boss's shield, a practice target. */
export interface Target {
  id: string;
  x: number;
  y: number;
  /** Hit radius, metres. */
  radius: number;
  /** Damage one shell does to it. */
  shellDamage: number;
  /** Shoot this first once it's within URGENT_RANGE_M: a rocket coming at the car. */
  urgent?: boolean;
}

export interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** A rock or scrap, thrown by a grabber (grabber.ts): it's slower, and falls faster. */
  rock?: boolean;
}

export type ShellOutcome =
  | { type: 'hit'; target: Target; x: number; y: number }
  | { type: 'landed'; x: number; y: number }
  | { type: 'flying' };

/** A cannon on the car: where its turret turns, and how long its barrel is, in chassis-local metres. */
export interface Mount {
  pivot: Vec2;
  barrel: number;
}

/** One mount per cannon fitted. */
export function cannonMounts(build: Build): Mount[] {
  return partPlacements(build)
    .filter((p) => p.part === 'cannon')
    .map(({ rect }) => {
      const pivot = artToLocal(rect.x + rect.w * PIVOT_IN_ART.x, rect.y + rect.h * PIVOT_IN_ART.y);
      const muzzle = artToLocal(rect.x + rect.w * MUZZLE_IN_ART.x, rect.y + rect.h * MUZZLE_IN_ART.y);
      return { pivot, barrel: Vec2.distance(pivot, muzzle) };
    });
}

/**
 * The target to shoot at from `from`, facing `facing` radians: the nearest
 * urgent one (a rocket) that's getting close; else the nearest within the cone
 * ahead; else the nearest anywhere in range; else null. Pure, for the tests.
 */
export function pickTarget(from: { x: number; y: number }, facing: number, targets: readonly Target[]): Target | null {
  const cone = (AIM_CONE_DEGREES * Math.PI) / 180;
  let ahead: Target | null = null;
  let anywhere: Target | null = null;
  let urgent: Target | null = null;
  let aheadDistance = Infinity;
  let anywhereDistance = Infinity;
  let urgentDistance = Infinity;
  for (const target of targets) {
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance > AIM_RANGE_M) continue;
    if (target.urgent && distance <= URGENT_RANGE_M && distance < urgentDistance) {
      urgent = target;
      urgentDistance = distance;
    }
    if (distance < anywhereDistance) {
      anywhere = target;
      anywhereDistance = distance;
    }
    const off = Math.abs(angleBetween(Math.atan2(dy, dx), facing));
    if (off <= cone && distance < aheadDistance) {
      ahead = target;
      aheadDistance = distance;
    }
  }
  return urgent ?? ahead ?? anywhere;
}

/** What a helicopter shoots at: a rocket getting close, else simply the nearest robot in range, any way round. */
export function pickNearest(from: { x: number; y: number }, targets: readonly Target[]): Target | null {
  const away = (t: Target) => Math.hypot(t.x - from.x, t.y - from.y);
  const nearest = (list: readonly Target[], range: number) =>
    list.filter((t) => away(t) <= range).reduce<Target | null>((best, t) => (best && away(best) <= away(t) ? best : t), null);
  const urgent = targets.filter((t) => t.urgent);
  return nearest(urgent, URGENT_RANGE_M) ?? nearest(targets, AIM_RANGE_M);
}

/** The signed difference a − b, in −π..π. */
export function angleBetween(a: number, b: number): number {
  return wrapAngle(a - b);
}

/**
 * Where a turret should point for a target at `relative` radians (relative
 * to the car, 0 = straight ahead), as an angle on the turret's arc.
 *
 * The arc runs over the top of the car: from 35° down at the front (−35°),
 * up through straight up (90°), to 35° down at the back (215°). A turret only
 * ever turns along it, so it never swings down through the car, even when a
 * robot passes right underneath. Near straight up it stops at 75° from level
 * either way: a barrel pointing at the sky looks silly and hits nothing.
 */
export function turretAngleFor(relative: number): number {
  const onArc = relative < -Math.PI / 2 ? relative + 2 * Math.PI : relative;
  const clamped = Math.max(MIN_ELEVATION, Math.min(Math.PI - MIN_ELEVATION, onArc));
  const tooSteep = clamped > MAX_ELEVATION && clamped < Math.PI - MAX_ELEVATION;
  if (!tooSteep) return clamped;
  return clamped < Math.PI / 2 ? MAX_ELEVATION : Math.PI - MAX_ELEVATION;
}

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

/** A target that seems to move faster than this has jumped (come back at its start), not flown, m/s. */
const FASTEST_TARGET = 30;

/** A car's cannons: where each turret points, their cooldowns, firing while the button is held. */
export class Cannons {
  private readonly cooldowns: number[];
  /**
   * Each turret's angle relative to the car, on its arc (see
   * `turretAngleFor`): 0 straight ahead, π/2 straight up, π straight back.
   */
  readonly aims: number[];

  /** Where every target was last step, so a free-aiming turret knows how fast each one moves. */
  private lastSeen = new Map<string, { x: number; y: number }>();

  /** `freeAim`: a helicopter's turret (see the top of this file). `gravity`: how fast shells drop here. */
  constructor(
    readonly mounts: readonly Mount[],
    private readonly freeAim = false,
    private readonly gravity = SHELL_GRAVITY,
  ) {
    // Two cannons take turns, so they fire twice as often rather than in pairs.
    this.cooldowns = mounts.map((_, i) => (i * FIRE_INTERVAL_SECONDS) / Math.max(1, mounts.length));
    this.aims = mounts.map(() => 0);
  }

  get count(): number {
    return this.mounts.length;
  }

  /**
   * Swings each turret towards its target (or back to the front), counts
   * down, and fires every ready cannon if `firing`. Returns the new shells.
   */
  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[]): Shell[] {
    const shells: Shell[] = [];
    for (let i = 0; i < this.mounts.length; i++) {
      const pivot = chassis.getWorldPoint(this.mounts[i]!.pivot);
      const turn = this.freeAim ? this.freeTurn(i, pivot, chassis, targets, dt) : this.turnOnArc(i, pivot, chassis, targets);
      this.aims[i]! += Math.max(-TURN_SPEED * dt, Math.min(TURN_SPEED * dt, turn));
      this.cooldowns[i] = Math.max(0, this.cooldowns[i]! - dt);
      if (!firing || this.cooldowns[i]! > 0) continue;
      this.cooldowns[i] = FIRE_INTERVAL_SECONDS;
      shells.push(this.fire(i, chassis));
    }
    if (this.freeAim) this.lastSeen = new Map(targets.map(({ id, x, y }) => [id, { x, y }]));
    return shells;
  }

  /** How far a car's turret has to turn, along its arc over the roof. */
  private turnOnArc(i: number, pivot: Vec2, chassis: Body, targets: readonly Target[]): number {
    const target = pickTarget(pivot, chassis.getAngle(), targets);
    const want = target ? turretAngleFor(angleBetween(aimAngle(pivot, target, this.gravity), chassis.getAngle())) : 0;
    return want - this.aims[i]!;
  }

  /** How far a helicopter's turret has to turn: any way round, the shortest way. */
  private freeTurn(i: number, pivot: Vec2, chassis: Body, targets: readonly Target[], dt: number): number {
    const target = pickNearest(pivot, targets);
    if (!target) return angleBetween(0, this.aims[i]!);
    const own = chassis.getLinearVelocity();
    const moving = this.velocityOf(target, dt);
    const angle = leadAngle(pivot, target, { x: moving.x - own.x, y: moving.y - own.y }, this.gravity);
    return angleBetween(angle - chassis.getAngle(), this.aims[i]!);
  }

  private velocityOf(target: Target, dt: number): { x: number; y: number } {
    const last = this.lastSeen.get(target.id);
    if (!last || dt <= 0) return { x: 0, y: 0 };
    const velocity = { x: (target.x - last.x) / dt, y: (target.y - last.y) / dt };
    return Math.hypot(velocity.x, velocity.y) > FASTEST_TARGET ? { x: 0, y: 0 } : velocity;
  }

  /** Back to ready, staggered and facing forward, as when the car is new (after a respawn). */
  reset(): void {
    this.cooldowns.forEach((_, i) => (this.cooldowns[i] = (i * FIRE_INTERVAL_SECONDS) / this.cooldowns.length));
    this.aims.fill(0);
    this.lastSeen.clear();
  }

  /** Fires along the barrel, wherever the turret points. */
  private fire(i: number, chassis: Body): Shell {
    const { pivot: pivotLocal, barrel } = this.mounts[i]!;
    const pivot = chassis.getWorldPoint(pivotLocal);
    const angle = chassis.getAngle() + this.aims[i]!;
    const muzzle = { x: pivot.x + Math.cos(angle) * barrel, y: pivot.y + Math.sin(angle) * barrel };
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
export function moveShell(shell: Shell, dt: number, world: World, targets: readonly Target[], gravity = SHELL_GRAVITY): ShellOutcome {
  const from = { x: shell.x, y: shell.y };
  shell.vy -= gravity * dt;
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
